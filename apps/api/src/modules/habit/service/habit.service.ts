import type { CreateHabitInput, Schedule, UpdateHabitInput } from '@kendali/shared-schema';
import { db, type DbExecutor } from '../../../core/database/client';
import { isUniqueViolation } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';
import { addDays } from '../../../core/time/calendar';
import { dateIn } from '../../../core/time/date-in';
import { isUuid } from '../../../core/validation/is-uuid';
import { getUserById, lockUserProfile } from '../../users';
import { findLogs, hasLogs } from '../repository/habit-log.repository';
import * as repo from '../repository/habit.repository';
import { calculateProgress, isMissedOn, isScheduledOn, type Progress } from './progress';

export interface HabitView extends Progress {
  habitId: string;
  name: string;
  icon: string;
  schedule: Schedule;
  isArchived: boolean;
  /** Sudah pernah ditandai, sehingga hanya bisa diarsipkan dan tidak bisa dihapus. */
  hasLogs: boolean;
}

export const habitNotFound = () => new AppError(404, 'HABIT_NOT_FOUND', 'Habit tidak ditemukan');

export function assertActive(habit: repo.Habit) {
  if (habit.isArchived) {
    throw new AppError(409, 'HABIT_ARCHIVED', 'Habit ini sudah diarsipkan. Pulihkan dulu untuk memakainya lagi');
  }
}

type ScheduleColumns = Pick<repo.HabitSchedule, 'days' | 'timesPerWeek'>;

const toColumns = (schedule: Schedule): ScheduleColumns =>
  schedule.type === 'days'
    ? { days: schedule.days, timesPerWeek: null }
    : { days: null, timesPerWeek: schedule.times };

const toSchedule = ({ days, timesPerWeek }: ScheduleColumns): Schedule =>
  days ? { type: 'days', days } : { type: 'weekly', times: timesPerWeek! };

const isSameSchedule = (a: ScheduleColumns, b: ScheduleColumns) =>
  a.timesPerWeek === b.timesPerWeek && String(a.days) === String(b.days);

function groupByHabit<T extends { habitId: string }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.habitId);
    if (group) group.push(row);
    else groups.set(row.habitId, [row]);
  }
  return groups;
}

/** Selalu tiga kueri, berapa pun jumlah habitnya. */
async function loadHabits(userId: string, today: string, tx: DbExecutor, habitId?: string): Promise<HabitView[]> {
  const habits = await repo.findHabits(userId, habitId, tx);
  const schedules = groupByHabit(await repo.findSchedules(userId, habitId, tx));
  const logs = groupByHabit(await findLogs(userId, { habitId }, tx));

  return habits.map(({ habitId, name, icon, isArchived }) => {
    const periods = schedules.get(habitId)!;
    const habitLogs = logs.get(habitId) ?? [];
    return {
      habitId,
      name,
      icon,
      schedule: toSchedule(periods.at(-1)!),
      isArchived,
      hasLogs: habitLogs.length > 0,
      ...calculateProgress(periods, habitLogs, today),
    };
  });
}

async function getToday(userId: string): Promise<string> {
  const user = await getUserById(userId);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  return dateIn(user.timezone);
}

export async function getHabits(userId: string): Promise<HabitView[]> {
  const today = await getToday(userId);
  // Ketiga kueri harus melihat keadaan yang sama, walau ada habit yang sedang dibuat atau dihapus.
  return db.transaction((tx) => loadHabits(userId, today, tx), {
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  });
}

/** Menjalankan perubahan pada satu habit yang terkunci, lalu mengembalikan keadaan terbarunya. */
export async function changeHabit(
  userId: string,
  habitId: string,
  change: (habit: repo.Habit, today: string, tx: DbExecutor) => Promise<void>,
): Promise<HabitView> {
  if (!isUuid(habitId)) throw habitNotFound();
  return db.transaction(async (tx) => {
    const { timezone } = await lockUserProfile(userId, 'share', tx);
    const habit = await repo.lockHabit(userId, habitId, tx);
    if (!habit) throw habitNotFound();
    const today = dateIn(timezone);
    await change(habit, today, tx);
    const [view] = await loadHabits(userId, today, tx, habit.habitId);
    return view;
  });
}

/** Kiriman ulang dengan `clientRequestId` yang sama mengembalikan habit pertama. */
export async function createHabit(userId: string, { schedule, ...input }: CreateHabitInput) {
  const findExisting = async () => {
    const habitId = await repo.findIdByRequestId(userId, input.clientRequestId);
    return habitId ? changeHabit(userId, habitId, async () => {}) : null;
  };

  const existing = await findExisting();
  if (existing) return { habit: existing, isNew: false };

  try {
    const habit = await db.transaction(async (tx) => {
      const { timezone } = await lockUserProfile(userId, 'share', tx);
      const today = dateIn(timezone);
      const { habitId } = await repo.insertHabit({ ...input, userId }, tx);
      await repo.insertSchedule({ userId, habitId, startsOn: today, ...toColumns(schedule) }, tx);
      const [view] = await loadHabits(userId, today, tx, habitId);
      return view;
    });
    return { habit, isNew: true };
  } catch (error) {
    // Kiriman yang sama selesai lebih dulu.
    const winner = isUniqueViolation(error) && (await findExisting());
    if (!winner) throw error;
    return { habit: winner, isNew: false };
  }
}

/** Membuka lagi jadwal yang ditutup hari ini, atau memulai yang baru dengan isi yang sama. */
async function reopenSchedule(latest: repo.HabitSchedule, today: string, tx: DbExecutor) {
  if (latest.endsOn && latest.endsOn >= today) return repo.updateSchedule(latest.scheduleId, { endsOn: null }, tx);
  const { userId, habitId, days, timesPerWeek } = latest;
  return repo.insertSchedule({ userId, habitId, days, timesPerWeek, startsOn: today }, tx);
}

/** Jadwal baru berlaku mulai hari ini; hari-hari sebelumnya tetap memakai jadwal lamanya. */
async function replaceSchedule(latest: repo.HabitSchedule, columns: ScheduleColumns, today: string, tx: DbExecutor) {
  if (isSameSchedule(latest, columns)) return latest;
  if (latest.startsOn >= today) return repo.updateSchedule(latest.scheduleId, columns, tx);
  await repo.updateSchedule(latest.scheduleId, { endsOn: addDays(today, -1) }, tx);
  const { userId, habitId } = latest;
  return repo.insertSchedule({ userId, habitId, startsOn: today, ...columns }, tx);
}

export async function updateHabit(userId: string, habitId: string, input: UpdateHabitInput): Promise<HabitView> {
  return changeHabit(userId, habitId, async (habit, today, tx) => {
    const { schedule, isArchived = habit.isArchived, ...look } = input;
    if (schedule && isArchived) assertActive(habit);

    let latest = await repo.findLatestSchedule(habit.habitId, tx);
    if (habit.isArchived && !isArchived) latest = await reopenSchedule(latest, today, tx);
    if (schedule) latest = await replaceSchedule(latest, toColumns(schedule), today, tx);
    if (!habit.isArchived && isArchived) {
      // Setelah pindah zona waktu, jadwalnya bisa saja baru mulai "besok".
      const endsOn = latest.startsOn > today ? latest.startsOn : today;
      await repo.updateSchedule(latest.scheduleId, { endsOn }, tx);
    }
    await repo.updateHabit(habit.habitId, { ...look, isArchived }, tx);
  });
}

/** Hanya habit yang belum pernah ditandai. */
export async function deleteHabit(userId: string, habitId: string): Promise<void> {
  if (!isUuid(habitId)) throw habitNotFound();
  await db.transaction(async (tx) => {
    const habit = await repo.lockHabit(userId, habitId, tx);
    if (!habit) throw habitNotFound();
    if (await hasLogs(habit.habitId, tx)) {
      throw new AppError(409, 'HABIT_IN_USE', 'Habit ini sudah punya riwayat. Arsipkan saja supaya riwayatnya tetap ada');
    }
    await repo.deleteHabit(habit.habitId, tx);
  });
}

/** Seluruh tanggal dalam satu bulan (YYYY-MM), masing-masing dinilai dengan jadwal yang berlaku saat itu. */
export async function getHabitDays(userId: string, habitId: string, month: string) {
  const [habit] = isUuid(habitId) ? await repo.findHabits(userId, habitId) : [];
  if (!habit) throw habitNotFound();

  const dates: string[] = [];
  for (let date = `${month}-01`; date.startsWith(month); date = addDays(date, 1)) dates.push(date);

  const [today, periods, logs] = await Promise.all([
    getToday(userId),
    repo.findSchedules(userId, habitId),
    findLogs(userId, { habitId, from: dates[0], to: dates.at(-1) }),
  ]);
  const statuses = new Map(logs.map(({ date, status }) => [date, status]));
  return dates.map((date) => {
    const status = statuses.get(date) ?? null;
    return {
      date,
      isScheduled: isScheduledOn(periods, date),
      isMissed: isMissedOn(periods, date, status, today),
      status,
    };
  });
}
