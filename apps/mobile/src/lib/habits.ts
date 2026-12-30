import type { CreateHabitInput, HabitIcon, Schedule, UpdateHabitInput } from '@kendali/shared-schema';
import { api } from './api';
import { saveTo } from './save';

export interface Habit {
  habitId: string;
  name: string;
  icon: HabitIcon;
  schedule: Schedule;
  isArchived: boolean;
  streak: { count: number; unit: 'day' | 'week' };
  /** Persen; kosong bila belum ada yang bisa dihitung. */
  consistency: number | null;
  today: { isDue: boolean; status: 'done' | 'skipped' | null };
  /** Hanya untuk jadwal mingguan. */
  week: { done: number; target: number } | null;
}

/** Semua data habit memakai awalan kunci ini. */
export const HABITS = 'habits';

export const getHabits = () => api<Habit[]>('/habits');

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
