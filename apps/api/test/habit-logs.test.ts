import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { habitLogsTable, usersTable } from '../src/core/database/schema';
import { resetDb } from './db';
import { type TestUser, newUser } from './finance-helpers';

let app: FastifyInstance;
let budi: TestUser;

const everyDay = { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] };

/** Tengah hari di Jakarta pada tanggal di bulan Desember 2026. 14 Desember adalah hari Senin. */
const goTo = (day: number) => vi.setSystemTime(new Date(Date.UTC(2026, 11, day, 5)));
const date = (day: number) => `2026-12-${String(day).padStart(2, '0')}`;

async function createId(schedule: object = everyDay): Promise<string> {
  const body = { name: 'Jalan pagi', icon: 'walk', schedule, clientRequestId: randomUUID() };
  return (await budi.call('POST', '/habits', body)).data.habitId;
}
const put = (id: string, day: string, status = 'done') => budi.call('PUT', `/habits/${id}/logs/${day}`, { status });
const remove = (id: string, day: string) => budi.call('DELETE', `/habits/${id}/logs/${day}`);

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  goTo(1);
  await resetDb();
  budi = await newUser(app);
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => app.close());

describe('check-in', () => {
  it('selesai, diganti menjadi dilewati, lalu dibatalkan', async () => {
    const id = await createId();
    expect(await put(id, date(1))).toMatchObject({
      status: 200,
      data: { habitId: id, streak: { count: 1 }, consistency: 100, today: { isDue: true, status: 'done' }, hasLogs: true },
    });
    expect((await put(id, date(1), 'skipped')).data).toMatchObject({
      streak: { count: 0 },
      today: { isDue: true, status: 'skipped' },
    });
    expect((await remove(id, date(1))).data).toMatchObject({ today: { isDue: true, status: null }, hasLogs: false });
    expect(await remove(id, date(1))).toMatchObject({ status: 200 });
    expect(await db.$count(habitLogsTable)).toBe(0);
  });

  it('permintaan bersamaan menghasilkan satu log', async () => {
    const id = await createId();
    const results = await Promise.all(Array.from({ length: 5 }, () => put(id, date(1))));
    expect(results.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    expect(await db.$count(habitLogsTable)).toBe(1);
  });

  it('bisa untuk hari ini sampai 7 hari ke belakang', async () => {
    const id = await createId();
    goTo(17);
    expect((await put(id, date(10))).status).toBe(200);
    expect(await put(id, date(9))).toMatchObject({ status: 400, code: 'DATE_TOO_OLD' });
    expect(await put(id, date(18))).toMatchObject({ status: 400, code: 'DATE_IN_FUTURE' });
    expect(await remove(id, date(9))).toMatchObject({ status: 400, code: 'DATE_TOO_OLD' });
    expect(await remove(id, date(18))).toMatchObject({ status: 400, code: 'DATE_IN_FUTURE' });
  });

  it('ditolak sebelum habit dibuat dan di hari yang tidak terjadwal', async () => {
    goTo(16); // Rabu
    const id = await createId({ type: 'days', days: [2, 3] });
    goTo(18);
    const notScheduled = { status: 409, code: 'NOT_SCHEDULED' };
    expect(await put(id, date(18))).toMatchObject(notScheduled);
    expect(await put(id, date(15))).toMatchObject(notScheduled);
    expect(await put(id, date(16))).toMatchObject({ status: 200 });
  });

  it('jadwal mingguan bisa ditandai di hari apa pun, juga setelah targetnya tercapai', async () => {
    const id = await createId({ type: 'weekly', times: 1 });
    expect((await put(id, date(1))).data.week).toEqual({ done: 1, target: 1 });
    goTo(2);
    expect((await put(id, date(2))).data.week).toEqual({ done: 2, target: 1 });
  });

  it('log yang sudah ada tetap bisa diubah setelah harinya keluar dari jadwal', async () => {
    const id = await createId();
    await put(id, date(1)); // Selasa
    await budi.call('PATCH', `/habits/${id}`, { schedule: { type: 'days', days: [5] } });
    expect((await put(id, date(1), 'skipped')).data.today).toEqual({ isDue: true, status: 'skipped' });
    expect((await remove(id, date(1))).data.today).toEqual({ isDue: false, status: null });
    expect(await put(id, date(1))).toMatchObject({ code: 'NOT_SCHEDULED' });
  });

  it('habit arsip tidak bisa ditandai maupun dibatalkan', async () => {
    const id = await createId();
    await put(id, date(1));
    await budi.call('PATCH', `/habits/${id}`, { isArchived: true });
    const archived = { status: 409, code: 'HABIT_ARCHIVED' };
    expect(await put(id, date(1), 'skipped')).toMatchObject(archived);
    expect(await remove(id, date(1))).toMatchObject(archived);
    expect(await db.$count(habitLogsTable)).toBe(1);
  });

  it('tanggal dan status yang salah ditolak', async () => {
    const id = await createId();
    const invalid = { status: 400, code: 'VALIDATION_ERROR' };
    for (const day of ['2026-02-30', 'kemarin', '2026-12-1']) {
      expect(await put(id, day)).toMatchObject(invalid);
      expect(await remove(id, day)).toMatchObject(invalid);
    }
    expect(await put(id, date(1), 'missed')).toMatchObject(invalid);
  });

  it('"hari ini" mengikuti zona waktu pengguna', async () => {
    const id = await createId();
    vi.setSystemTime(new Date('2026-12-16T16:00:00Z')); // 23.00 di Jakarta, 01.00 esoknya di Jayapura
    expect(await put(id, date(17))).toMatchObject({ status: 400, code: 'DATE_IN_FUTURE' });
    await db.update(usersTable).set({ timezone: 'Asia/Jayapura' });
    expect((await put(id, date(17))).data.today).toEqual({ isDue: true, status: 'done' });
    expect((await budi.call('GET', '/habits')).data[0].today.status).toBe('done');
  });
});

describe('kalender satu bulan', () => {
  type Day = { date: string; isScheduled: boolean; isMissed: boolean; status: string | null };
  const days = async (id: string, month: string): Promise<Day[]> =>
    (await budi.call('GET', `/habits/${id}/days?month=${month}`)).data;

  it('memuat semua tanggal dan memakai jadwal yang berlaku pada masing-masing tanggal', async () => {
    goTo(8);
    const id = await createId();
    await put(id, date(8));
    goTo(10);
    await put(id, date(9), 'skipped');
    await budi.call('PATCH', `/habits/${id}`, { schedule: { type: 'days', days: [1] } });

    const december = await days(id, '2026-12');
    expect(december).toHaveLength(31);
    expect([december[0].date, december[30].date]).toEqual(['2026-12-01', '2026-12-31']);
    const scheduled = december.filter((day) => day.isScheduled).map((day) => Number(day.date.slice(-2)));
    expect(scheduled).toEqual([8, 9, 14, 21, 28]);
    expect(december.filter((day) => day.status)).toEqual([
      { date: '2026-12-08', isScheduled: true, isMissed: false, status: 'done' },
      { date: '2026-12-09', isScheduled: true, isMissed: false, status: 'skipped' },
    ]);
  });

  it('terlewat hanya hari terjadwal tanpa tanda sebelum hari ini, dan tidak pernah untuk jadwal mingguan', async () => {
    const id = await createId();
    await put(id, date(1));
    goTo(4);
    await put(id, date(3), 'skipped');
    // Tanggal 4 dan 5 memakai jadwal mingguan, lalu kembali ke hari tertentu.
    await budi.call('PATCH', `/habits/${id}`, { schedule: { type: 'weekly', times: 2 } });
    goTo(6);
    await budi.call('PATCH', `/habits/${id}`, { schedule: everyDay });
    goTo(8);
    const missed = (await days(id, '2026-12')).filter((day) => day.isMissed).map((day) => day.date);
    expect(missed).toEqual([date(2), date(6), date(7)]);
  });

  it('panjang bulan mengikuti kalender', async () => {
    const id = await createId();
    expect(await days(id, '2027-02')).toHaveLength(28);
    expect(await days(id, '2028-02')).toHaveLength(29);
  });

  it('bulan wajib diisi dengan benar', async () => {
    const id = await createId();
    const invalid = { status: 400, code: 'VALIDATION_ERROR' };
    expect(await budi.call('GET', `/habits/${id}/days`)).toMatchObject(invalid);
    expect(await budi.call('GET', `/habits/${id}/days?month=2026-13`)).toMatchObject(invalid);
  });
});
