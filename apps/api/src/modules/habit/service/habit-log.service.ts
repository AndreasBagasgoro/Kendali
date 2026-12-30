import type { DbExecutor } from '../../../core/database/client';
import { AppError } from '../../../core/errors/app-error';
import { addDays } from '../../../core/time/calendar';
import { deleteLog, findLogs, saveLog } from '../repository/habit-log.repository';
import { findSchedules, type Habit } from '../repository/habit.repository';
import { assertActive, changeHabit, type HabitView } from './habit.service';
import { isScheduledOn, type Log } from './progress';

const MAX_DAYS_BACK = 7;

function assertEditable(habit: Habit, date: string, today: string) {
  assertActive(habit);
  if (date > today) throw new AppError(400, 'DATE_IN_FUTURE', 'Tanggal tidak boleh setelah hari ini');
  if (date < addDays(today, -MAX_DAYS_BACK)) {
    throw new AppError(400, 'DATE_TOO_OLD', `Hanya ${MAX_DAYS_BACK} hari terakhir yang bisa diubah`);
  }
}

async function assertScheduled({ userId, habitId }: Habit, date: string, tx: DbExecutor) {
  if (isScheduledOn(await findSchedules(userId, habitId, tx), date)) return;
  // Log yang sudah ada tetap bisa diganti, walau jadwalnya berubah sesudah itu.
  const existing = await findLogs(userId, { habitId, from: date, to: date }, tx);
  if (existing.length === 0) {
    throw new AppError(409, 'NOT_SCHEDULED', 'Habit ini tidak terjadwal pada tanggal itu');
  }
}

export async function setLog(userId: string, habitId: string, log: Log): Promise<HabitView> {
  return changeHabit(userId, habitId, async (habit, today, tx) => {
    assertEditable(habit, log.date, today);
    await assertScheduled(habit, log.date, tx);
    await saveLog({ userId, habitId: habit.habitId, ...log }, tx);
  });
}

/** Tetap berhasil bila lognya sudah tidak ada. */
export async function removeLog(userId: string, habitId: string, date: string): Promise<HabitView> {
  return changeHabit(userId, habitId, async (habit, today, tx) => {
    assertEditable(habit, date, today);
    await deleteLog(habit.habitId, date, tx);
  });
}
