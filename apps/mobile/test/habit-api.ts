import type { Habit } from '../src/lib/habits';
import { ok } from './fake-api';
import type { Routes } from './open-app';

const id = (n: number) => `eeeeeeee-0000-4000-8000-00000000000${n}`;

export const habit = (n: number, name: string, data: Partial<Habit> = {}): Habit => ({
  habitId: id(n),
  name,
  icon: 'other',
  schedule: { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] },
  isArchived: false,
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

/** Server palsu yang mengingat habit. `sent` berisi semua permintaan yang mengubah data. */
export function habitApi(habits: Habit[]) {
  const sent: Record<string, any>[] = [];
  const created = new Map<string, string>();
  const change = (habitId: string, data: object) => {
    const index = habits.findIndex((item) => item.habitId === habitId);
    habits[index] = { ...habits[index], ...data };
    return ok(habits[index]);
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
    routes[`PATCH /habits/${id(n)}`] = (body) => {
      sent.push(body);
      return change(id(n), body);
    };
  }
  return { routes, sent };
}
