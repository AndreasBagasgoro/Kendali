import { randomUUID } from 'node:crypto';
import { asc } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { habitLogsTable, habitSchedulesTable, habitsTable } from '../src/core/database/schema';
import { resetDb } from './db';
import { type TestUser, newUser } from './finance-helpers';

let app: FastifyInstance;
let budi: TestUser;

const everyDay = { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] };
const workdays = { type: 'days', days: [1, 2, 3, 4, 5] };
const thrice = { type: 'weekly', times: 3 };

const habit = (change: object = {}) => ({
  name: 'Jalan pagi',
  icon: 'walk',
  schedule: everyDay,
  clientRequestId: randomUUID(),
  ...change,
});

/** Tengah hari di Jakarta pada tanggal di bulan Desember 2026. 14 Desember adalah hari Senin. */
const goTo = (day: number) => vi.setSystemTime(new Date(Date.UTC(2026, 11, day, 5)));

async function createId(change: object = {}): Promise<string> {
  const { status, data } = await budi.call('POST', '/habits', habit(change));
  expect(status).toBe(201);
  return data.habitId;
}

const patch = (id: string, body: object) => budi.call('PATCH', `/habits/${id}`, body);
const log = (id: string, day: number, status = 'done') =>
  budi.call('PUT', `/habits/${id}/logs/2026-12-${day}`, { status });

const periods = () =>
  db
    .select({
      startsOn: habitSchedulesTable.startsOn,
      endsOn: habitSchedulesTable.endsOn,
      days: habitSchedulesTable.days,
      times: habitSchedulesTable.timesPerWeek,
    })
    .from(habitSchedulesTable)
    .orderBy(asc(habitSchedulesTable.startsOn));

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  goTo(14);
  await resetDb();
  budi = await newUser(app);
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => app.close());

describe('membuat habit', () => {
  it('menghasilkan habit yang siap ditandai', async () => {
    const { status, data } = await budi.call('POST', '/habits', habit());
    expect(status).toBe(201);
    expect(data).toEqual({
      habitId: expect.any(String),
      name: 'Jalan pagi',
      icon: 'walk',
      schedule: everyDay,
      isArchived: false,
      hasLogs: false,
      streak: { count: 0, unit: 'day' },
      consistency: null,
      today: { isDue: true, status: null },
      week: null,
    });
    expect((await budi.call('GET', '/habits')).data).toEqual([data]);
  });

  it('jadwal mingguan memuat kemajuan minggu ini', async () => {
    const { data } = await budi.call('POST', '/habits', habit({ schedule: thrice }));
    expect(data).toMatchObject({
      schedule: thrice,
      streak: { count: 0, unit: 'week' },
      week: { done: 0, target: 3 },
    });
  });

  it('kiriman ulang mengembalikan habit yang pertama', async () => {
    const body = habit();
    const first = await budi.call('POST', '/habits', body);
    const again = await budi.call('POST', '/habits', { ...body, name: 'Lain' });
    expect(again).toMatchObject({ status: 200, data: { habitId: first.data.habitId, name: 'Jalan pagi' } });
    expect(await db.$count(habitsTable)).toBe(1);
  });

  it('kiriman bersamaan menghasilkan satu habit dan satu jadwal', async () => {
    const body = habit();
    const results = await Promise.all(Array.from({ length: 5 }, () => budi.call('POST', '/habits', body)));
    expect(results.map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(results.map(({ data }) => data.habitId)).size).toBe(1);
    expect(await db.$count(habitSchedulesTable)).toBe(1);
  });

  it('kode permintaan yang sama milik orang lain tidak bertabrakan', async () => {
    const ani = await newUser(app, 'ani@x.com');
    const body = habit();
    expect((await budi.call('POST', '/habits', body)).status).toBe(201);
    expect((await ani.call('POST', '/habits', body)).status).toBe(201);
  });

  it('isian yang salah ditolak', async () => {
    const res = await budi.call('POST', '/habits', habit({ schedule: { type: 'days', days: [] } }));
    expect(res).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    expect(await db.$count(habitsTable)).toBe(0);
  });
});

it('daftar memuat semua habit termasuk arsip, urut waktu dibuat', async () => {
  await createId({ name: 'Baca' });
  const id = await createId({ name: 'Air putih' });
  await createId({ name: 'Doa', schedule: thrice });
  await patch(id, { isArchived: true });
  const { data } = await budi.call('GET', '/habits');
  expect(data.map((item: { name: string; isArchived: boolean }) => [item.name, item.isArchived])).toEqual([
    ['Baca', false],
    ['Air putih', true],
    ['Doa', false],
  ]);
});

describe('mengubah habit', () => {
  it('nama dan ikon tidak menyentuh jadwalnya', async () => {
    const id = await createId();
    goTo(16);
    expect((await patch(id, { name: 'Lari', icon: 'exercise' })).data).toMatchObject({ name: 'Lari', icon: 'exercise' });
    expect(await periods()).toHaveLength(1);
  });

  it('jadwal baru berlaku mulai hari ini', async () => {
    const id = await createId();
    goTo(17);
    expect((await patch(id, { schedule: thrice })).data.schedule).toEqual(thrice);
    expect(await periods()).toEqual([
      { startsOn: '2026-12-14', endsOn: '2026-12-16', days: everyDay.days, times: null },
      { startsOn: '2026-12-17', endsOn: null, days: null, times: 3 },
    ]);
  });

  it('dua perubahan di hari yang sama tetap satu baris', async () => {
    const id = await createId();
    await patch(id, { schedule: thrice });
    expect(await periods()).toEqual([{ startsOn: '2026-12-14', endsOn: null, days: null, times: 3 }]);

    goTo(17);
    await patch(id, { schedule: workdays });
    await patch(id, { schedule: everyDay });
    expect(await periods()).toEqual([
      { startsOn: '2026-12-14', endsOn: '2026-12-16', days: null, times: 3 },
      { startsOn: '2026-12-17', endsOn: null, days: everyDay.days, times: null },
    ]);
  });

  it('jadwal yang sama tidak membuat baris baru', async () => {
    const id = await createId();
    goTo(17);
    await patch(id, { name: 'Lari', schedule: everyDay });
    expect(await periods()).toHaveLength(1);
  });

  it('perubahan jadwal bersamaan tidak saling merusak', async () => {
    const id = await createId();
    goTo(17);
    const results = await Promise.all([thrice, workdays, thrice, workdays].map((schedule) => patch(id, { schedule })));
    expect(results.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    expect(await periods()).toHaveLength(2);
  });

  it('jadwal lama tetap menilai hari-hari lama', async () => {
    const id = await createId({ schedule: { type: 'days', days: [1, 3] } });
    await log(id, 14);
    goTo(16);
    await log(id, 16);
    goTo(17);
    const { data } = await patch(id, { schedule: everyDay });
    expect(data.streak).toEqual({ count: 2, unit: 'day' });
  });
});

describe('mengarsipkan dan memulihkan', () => {
  it('masa arsip tidak punya jadwal', async () => {
    const id = await createId();
    await log(id, 14);
    goTo(15);
    expect((await patch(id, { isArchived: true })).data).toMatchObject({ isArchived: true, schedule: everyDay });
    goTo(18);
    const { data } = await patch(id, { isArchived: false });
    expect(data).toMatchObject({ isArchived: false, schedule: everyDay, today: { isDue: true } });
    expect(await periods()).toEqual([
      { startsOn: '2026-12-14', endsOn: '2026-12-15', days: everyDay.days, times: null },
      { startsOn: '2026-12-18', endsOn: null, days: everyDay.days, times: null },
    ]);
  });

  it('dipulihkan di hari yang sama membuka jadwal yang tadi', async () => {
    const id = await createId();
    await patch(id, { isArchived: true });
    await patch(id, { isArchived: false });
    expect(await periods()).toEqual([{ startsOn: '2026-12-14', endsOn: null, days: everyDay.days, times: null }]);
  });

  it('mengulang perintah yang sama tidak mengubah apa pun', async () => {
    const id = await createId();
    await patch(id, { isArchived: false });
    await patch(id, { isArchived: true });
    goTo(16);
    await patch(id, { isArchived: true });
    expect(await periods()).toEqual([
      { startsOn: '2026-12-14', endsOn: '2026-12-14', days: everyDay.days, times: null },
    ]);
  });

  it('jadwal habit arsip hanya bisa diubah sambil dipulihkan', async () => {
    const id = await createId();
    await patch(id, { isArchived: true });
    goTo(16);
    expect(await patch(id, { name: 'Lari', schedule: thrice })).toMatchObject({ status: 409, code: 'HABIT_ARCHIVED' });
    expect((await patch(id, { name: 'Sore' })).data.name).toBe('Sore');

    const { data } = await patch(id, { isArchived: false, schedule: thrice });
    expect(data).toMatchObject({ name: 'Sore', schedule: thrice });
    expect(await periods()).toEqual([
      { startsOn: '2026-12-14', endsOn: '2026-12-14', days: everyDay.days, times: null },
      { startsOn: '2026-12-16', endsOn: null, days: null, times: 3 },
    ]);
  });

  it('tetap bisa diarsipkan setelah pindah ke zona yang masih kemarin', async () => {
    vi.setSystemTime(new Date('2026-12-14T18:00:00Z')); // 15 Desember di Jakarta, 14 Desember di London
    const id = await createId();
    await budi.call('PATCH', '/users/me', { timezone: 'Europe/London' });
    expect((await patch(id, { schedule: thrice })).status).toBe(200);
    expect((await patch(id, { isArchived: true })).status).toBe(200);
    expect(await periods()).toEqual([{ startsOn: '2026-12-15', endsOn: '2026-12-15', days: null, times: 3 }]);
  });
});

describe('menghapus habit', () => {
  it('yang belum punya log terhapus beserta jadwalnya', async () => {
    const id = await createId();
    expect((await budi.call('DELETE', `/habits/${id}`)).status).toBe(200);
    expect(await db.$count(habitsTable)).toBe(0);
    expect(await db.$count(habitSchedulesTable)).toBe(0);
    expect(await budi.call('DELETE', `/habits/${id}`)).toMatchObject({ status: 404, code: 'HABIT_NOT_FOUND' });
  });

  it('yang sudah punya log ditolak dan log-nya tetap ada', async () => {
    const id = await createId();
    await log(id, 14);
    expect(await budi.call('DELETE', `/habits/${id}`)).toMatchObject({ status: 409, code: 'HABIT_IN_USE' });
    expect(await db.$count(habitLogsTable)).toBe(1);
  });

  it('bersamaan dengan check-in tidak pernah menghilangkan log', async () => {
    const id = await createId();
    const [removed, logged] = await Promise.all([budi.call('DELETE', `/habits/${id}`), log(id, 14)]);
    expect([
      [200, 404],
      [409, 200],
    ]).toContainEqual([removed.status, logged.status]);
  });
});

describe('akses', () => {
  const endpoints = (id: string) =>
    [
      ['PATCH', `/habits/${id}`, { name: 'Curi' }],
      ['DELETE', `/habits/${id}`, undefined],
      ['GET', `/habits/${id}/days?month=2026-12`, undefined],
      ['PUT', `/habits/${id}/logs/2026-12-14`, { status: 'done' }],
      ['DELETE', `/habits/${id}/logs/2026-12-14`, undefined],
    ] as const;

  it('habit orang lain, yang tidak ada, dan ID yang salah dianggap tidak ada', async () => {
    const ani = await newUser(app, 'ani@x.com');
    const id = await createId();
    await log(id, 14);
    for (const target of [id, randomUUID(), 'abc']) {
      for (const [method, url, body] of endpoints(target)) {
        const res = await ani.call(method, url, body);
        expect([method, url, res.status, res.code]).toEqual([method, url, 404, 'HABIT_NOT_FOUND']);
      }
    }
    expect((await ani.call('GET', '/habits')).data).toEqual([]);
    expect((await budi.call('GET', '/habits')).data[0]).toMatchObject({ name: 'Jalan pagi', streak: { count: 1 } });
  });

  it('semua endpoint memerlukan login', async () => {
    const id = await createId();
    const all = [['GET', '/habits'], ['POST', '/habits'], ...endpoints(id)] as const;
    for (const [method, url] of all) {
      const res = await app.inject({ method, url: `/api/v1${url}` });
      expect([method, url, res.statusCode]).toEqual([method, url, 401]);
    }
  });
});
