import type { CreateHabitInput, HabitIcon, Schedule, UpdateHabitInput } from '@kendali/shared-schema';
import { api, ApiError } from './api';
import { saveTo, thenRefresh } from './save';

export type HabitStatus = 'done' | 'skipped';

export interface Habit {
  habitId: string;
  name: string;
  icon: HabitIcon;
  schedule: Schedule;
  isArchived: boolean;
  /** Sudah pernah ditandai, sehingga hanya bisa diarsipkan. */
  hasLogs: boolean;
  streak: { count: number; unit: 'day' | 'week' };
  /** Persen; kosong bila belum ada yang bisa dihitung. */
  consistency: number | null;
  today: { isDue: boolean; status: HabitStatus | null };
  /** Hanya untuk jadwal mingguan. */
  week: { done: number; target: number } | null;
}

export interface HabitDay {
  date: string;
  isScheduled: boolean;
  isMissed: boolean;
  status: HabitStatus | null;
}

/** Hari ini dan sekian hari sebelumnya bisa ditandai; batas yang sama berlaku di API. */
export const EDITABLE_DAYS_BACK = 7;

/** Semua data habit memakai awalan kunci ini. */
export const HABITS = 'habits';

export const getHabits = () => api<Habit[]>('/habits');
export const getHabitDays = (habitId: string, month: string) =>
  api<HabitDay[]>(`/habits/${habitId}/days?month=${month}`);

/** 1 (Senin) sampai 7 (Minggu), sama dengan API. */
export const weekDays = [
  { day: 1, name: 'Senin', short: 'Sen' },
  { day: 2, name: 'Selasa', short: 'Sel' },
  { day: 3, name: 'Rabu', short: 'Rab' },
  { day: 4, name: 'Kamis', short: 'Kam' },
  { day: 5, name: 'Jumat', short: 'Jum' },
  { day: 6, name: 'Sabtu', short: 'Sab' },
  { day: 7, name: 'Minggu', short: 'Min' },
];

/** "Setiap hari", "Sen, Rab, Jum", atau "3 kali seminggu". */
export function scheduleText(schedule: Schedule): string {
  if (schedule.type === 'weekly') return `${schedule.times} kali seminggu`;
  if (schedule.days.length === weekDays.length) return 'Setiap hari';
  return weekDays
    .filter(({ day }) => schedule.days.includes(day))
    .map(({ short }) => short)
    .join(', ');
}

export const isSameSchedule = (one: Schedule, other: Schedule) => scheduleText(one) === scheduleText(other);

const patchHabit = (habitId: string, input: UpdateHabitInput) =>
  api<Habit>(`/habits/${habitId}`, { method: 'PATCH', body: input });

async function sendHabit(input: CreateHabitInput): Promise<Habit> {
  const saved = await api<Habit>('/habits', { method: 'POST', body: input });
  const { name, icon, schedule } = input;
  if (saved.name === name && saved.icon === icon && isSameSchedule(saved.schedule, schedule)) return saved;
  // Kiriman sebelumnya ternyata tersimpan, tetapi isiannya sudah diubah sejak itu.
  return patchHabit(saved.habitId, { name, icon, schedule });
}

/** Aman diulang dengan `clientRequestId` yang sama: habitnya tetap satu. */
export const createHabit = (input: CreateHabitInput) => saveTo(HABITS, 'list', 'habitId', sendHabit(input));

export const updateHabit = (habitId: string, input: UpdateHabitInput) =>
  saveTo(HABITS, 'list', 'habitId', patchHabit(habitId, input));

/** `null` membatalkan tandanya. */
export const setHabitLog = (habitId: string, date: string, status: HabitStatus | null) =>
  saveTo(
    HABITS,
    'list',
    'habitId',
    api<Habit>(`/habits/${habitId}/logs/${date}`, status ? { method: 'PUT', body: { status } } : { method: 'DELETE' }),
  );

async function removeHabit(habitId: string): Promise<void> {
  try {
    await api(`/habits/${habitId}`, { method: 'DELETE' });
  } catch (error) {
    // Sudah terhapus, misalnya oleh percobaan sebelumnya yang balasannya tidak sampai.
    if (!(error instanceof ApiError) || error.code !== 'HABIT_NOT_FOUND') throw error;
  }
}

/** Hanya untuk habit yang belum pernah ditandai. */
export const deleteHabit = (habitId: string) => thenRefresh(HABITS, removeHabit(habitId));
