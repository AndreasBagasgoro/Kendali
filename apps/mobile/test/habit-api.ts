import type { Habit, HabitDay } from '../src/lib/habits';
import { addDays, monthCells } from '../src/lib/date';
import { fail, ok } from './fake-api';
import type { Routes } from './open-app';

const id = (n: number) => `eeeeeeee-0000-4000-8000-00000000000${n}`;

/** Hari Minggu. Tes yang memakai tanggal menetapkan ini sebagai hari ini. */
export const TODAY = '2026-12-20';
/** Semua habit di server palsu dibuat pada tanggal ini. */
const CREATED = '2026-12-05';

export const habit = (n: number, name: string, data: Partial<Habit> = {}): Habit => ({
  habitId: id(n),
  name,
  icon: 'other',
  schedule: { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] },
  isArchived: false,
  hasLogs: false,
  streak: { count: 0, unit: 'day' },
  consistency: null,
  today: { isDue: true, status: null },
  week: null,
  ...data,
});
export const walk = habit(1, 'Jalan pagi', { icon: 'walk' });
export const journal = habit(2, 'Menulis jurnal', {
  icon: 'write',
  schedule: { type: 'days', days: [1, 3, 5] },
  today: { isDue: false, status: null },
});
export const sport = habit(3, 'Olahraga', {
  icon: 'exercise',
  schedule: { type: 'weekly', times: 3 },
  streak: { count: 0, unit: 'week' },
  week: { done: 0, target: 3 },
});

type Logs = Record<string, 'done' | 'skipped'>;

/** Server palsu yang mengingat habit dan tandanya. `sent` berisi semua permintaan yang mengubah data. */
export function habitApi(habits: Habit[], logs: Logs = {}) {
  const sent: Record<string, any>[] = [];
  const created = new Map<string, string>();
  const change = (habitId: string, data: object) => {
    const index = habits.findIndex((item) => item.habitId === habitId);
    habits[index] = { ...habits[index], ...data };
    return ok(habits[index]);
  };
  const afterMark = (habitId: string) => {
    const { streak, today } = habits.find((item) => item.habitId === habitId)!;
    const status = logs[TODAY] ?? null;
    return change(habitId, {
      hasLogs: Object.keys(logs).length > 0,
      streak: { ...streak, count: Object.values(logs).filter((log) => log === 'done').length },
      today: { ...today, status },
    });
  };
  const routes: Routes = {
    'GET /habits': () => ok([...habits]),
    'POST /habits': (body) => {
      sent.push(body);
      const { clientRequestId, ...data } = body;
      if (!created.has(clientRequestId)) {
        habits.push(habit(9, data.name, data));
        created.set(clientRequestId, id(9));
      }
      return ok(habits.find(({ habitId }) => habitId === created.get(clientRequestId)));
    },
  };
  for (const n of [1, 2, 3, 9]) {
    const path = `/habits/${id(n)}`;
    routes[`PATCH ${path}`] = (body) => {
      sent.push(body);
      return change(id(n), body);
    };
    routes[`DELETE ${path}`] = () => {
      sent.push({ deleted: id(n) });
      if (Object.keys(logs).length > 0) return fail(409, 'HABIT_IN_USE', 'Habit ini sudah punya riwayat');
      habits.splice(habits.findIndex((item) => item.habitId === id(n)), 1);
      return ok({ message: 'Habit dihapus' });
    };
    routes[`GET ${path}/days`] = (_body, _headers, { month }) => {
      const { schedule } = habits.find((item) => item.habitId === id(n))!;
      const days = monthCells(month).flatMap((date): HabitDay[] => {
        if (!date) return [];
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
        const isRequired = schedule.type === 'days' && schedule.days.includes(weekday);
        const isScheduled = date >= CREATED && (isRequired || schedule.type === 'weekly');
        const status = logs[date] ?? null;
        return [{ date, isScheduled, status, isMissed: isScheduled && isRequired && !status && date < TODAY }];
      });
      return ok(days);
    };
    for (let date = CREATED; date <= TODAY; date = addDays(date, 1)) {
      routes[`PUT ${path}/logs/${date}`] = ({ status }) => {
        sent.push({ date, status });
        logs[date] = status;
        return afterMark(id(n));
      };
      routes[`DELETE ${path}/logs/${date}`] = () => {
        sent.push({ date, status: null });
        delete logs[date];
        return afterMark(id(n));
      };
    }
  }
  return { routes, sent, logs };
}
