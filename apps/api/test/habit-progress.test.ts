import { describe, expect, it } from 'vitest';
import { addDays, mondayOf, weekdayOf } from '../src/core/time/calendar';
import { calculateProgress, isScheduledOn, type Log, type Period } from '../src/modules/habit/service/progress';

const TODAY = '2026-12-17'; // Kamis
const everyDay = [1, 2, 3, 4, 5, 6, 7];

/** Tanggal ditulis pendek: `11-30` atau, untuk Desember, cukup `17`. */
const date = (short: string | number) => (String(short).includes('-') ? `2026-${short}` : `2026-12-${String(short).padStart(2, '0')}`);
const onDays = (days: number[], startsOn: string | number, endsOn?: string | number): Period => ({
  startsOn: date(startsOn),
  endsOn: endsOn === undefined ? null : date(endsOn),
  days,
  timesPerWeek: null,
});
const weekly = (timesPerWeek: number, startsOn: string | number, endsOn?: string | number): Period => ({
  ...onDays([], startsOn, endsOn),
  days: null,
  timesPerWeek,
});
const done = (...dates: (string | number)[]): Log[] => dates.map((item) => ({ date: date(item), status: 'done' }));
const skipped = (...dates: (string | number)[]): Log[] => dates.map((item) => ({ date: date(item), status: 'skipped' }));
const streak = (periods: Period[], logs: Log[], today = TODAY) => {
  const { count, unit } = calculateProgress(periods, logs, today).streak;
  return `${count} ${unit}`;
};

describe('kalender', () => {
  it('melewati batas bulan dan tahun', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('minggu dimulai hari Senin', () => {
    expect([weekdayOf('2026-12-14'), weekdayOf('2026-12-20')]).toEqual([1, 7]);
    expect([mondayOf('2026-12-14'), mondayOf('2026-12-20')]).toEqual(['2026-12-14', '2026-12-14']);
  });
});

describe('streak hari tertentu', () => {
  const daily = [onDays(everyDay, 1)];
  it.each([
    ['hari ini belum ditandai', daily, done(14, 15, 16), '3 day'],
    ['hari ini sudah selesai', daily, done(14, 15, 16, 17), '4 day'],
    ['hari yang dilewati tidak menambah maupun memutus', daily, [...done(14, 16), ...skipped(15)], '2 day'],
    ['hari ini dilewati', daily, [...done(15, 16), ...skipped(17)], '2 day'],
    ['hari kosong memutus', daily, done(14, 16), '1 day'],
    ['kemarin kosong', daily, done(14, 15), '0 day'],
    ['tanpa log', daily, [], '0 day'],
    ['hari di luar jadwal tidak memutus', [onDays([1, 3, 5], 1)], done(11, 14, 16), '3 day'],
    [
      'jadwal lama tetap menilai hari-hari lama',
      [onDays([1, 3, 5], 1, 16), onDays(everyDay, 17)],
      done(11, 14, 16, 17),
      '4 day',
    ],
    ['masa arsip tidak memutus', [onDays(everyDay, 1, 14), onDays(everyDay, 17)], done(14, 17), '2 day'],
    ['jadwal mingguan sebelumnya tidak ikut dihitung', [weekly(3, 1, 15), onDays(everyDay, 16)], done(14, 15, 16), '1 day'],
  ])('%s', (_, periods, logs, expected) => {
    expect(streak(periods, logs)).toBe(expected);
  });
});

describe('streak mingguan', () => {
  const since = '11-30'; // Senin
  const firstWeek = done('11-30', 1, 2);
  it.each([
    ['minggu berjalan yang belum cukup tidak memutus', [weekly(3, 7)], done(7, 9, 11, 14), '1 week'],
    ['minggu berjalan yang sudah cukup ikut dihitung', [weekly(3, 7)], done(7, 9, 11, 14, 15, 16), '2 week'],
    ['minggu yang kurang memutus', [weekly(3, since)], [...firstWeek, ...done(7, 9)], '0 week'],
    [
      'minggu kurang yang punya hari dilewati tidak memutus',
      [weekly(3, since)],
      [...firstWeek, ...done(7, 9), ...skipped(11)],
      '1 week',
    ],
    ['berganti dari hari tertentu memulai streak baru', [onDays(everyDay, 1, 16), weekly(3, 17)], done(14, 15, 16), '0 week'],
    [
      'streak mingguan sebelum jadwal hari tertentu tidak disambung',
      [weekly(3, since, 6), onDays(everyDay, 7, 13), weekly(1, 14)],
      [...firstWeek, ...done(7, 8, 14)],
      '1 week',
    ],
    [
      'target yang berubah dinilai per minggu',
      [weekly(3, since, 13), weekly(1, 14)],
      [...firstWeek, ...done(7, 8, 9, 14)],
      '3 week',
    ],
  ])('%s', (_, periods, logs, expected) => {
    expect(streak(periods, logs)).toBe(expected);
  });

  it('minggu yang terpotong arsip tidak dianggap gagal', () => {
    const periods = [weekly(3, since, 9), weekly(3, 14)];
    const logs = [...firstWeek, ...done(8, 14, 16, 18)];
    expect(streak(periods, logs, '2026-12-24')).toBe('2 week');
  });
});

describe('konsistensi', () => {
  const consistency = (periods: Period[], logs: Log[], today = TODAY) =>
    calculateProgress(periods, logs, today).consistency;

  it('selesai dibagi hari terjadwal yang tidak dilewati', () => {
    expect(consistency([onDays(everyDay, 8)], [...done(8, 9, 10, 11, 12, 17), ...skipped(13)])).toBe(67);
  });

  it('hari ini baru ikut setelah ditandai', () => {
    expect(consistency([onDays(everyDay, 16)], done(16))).toBe(100);
    expect(consistency([onDays(everyDay, 17)], [])).toBeNull();
  });

  it('hanya 30 hari terakhir', () => {
    // 18 November sampai 17 Desember; log 17 November sudah di luar rentang.
    expect(consistency([onDays(everyDay, '11-01')], done('11-17', 17))).toBe(3);
  });

  it('tidak melebihi 100 walau ada log dari jadwal yang sudah diganti', () => {
    expect(consistency([onDays([4], 17)], done(17))).toBe(100);
    expect(consistency([onDays(everyDay, 16, 16), onDays([5], 17)], done(16, 17))).toBe(100);
  });

  it('mingguan: kelebihan di satu minggu tidak menutupi minggu lain', () => {
    // Minggu 30 Nov selesai 5 dari target 3, minggu 7 Des selesai 1.
    expect(consistency([weekly(3, '11-30')], done('11-30', 1, 2, 3, 4, 7))).toBe(67);
  });

  it('mingguan: minggu berjalan dan minggu yang tidak utuh tidak ikut', () => {
    expect(consistency([weekly(3, 10)], done(10, 11, 14))).toBeNull();
  });
});

describe('hari ini', () => {
  const today = (periods: Period[], logs: Log[]) => {
    const { today, week } = calculateProgress(periods, logs, TODAY);
    return { ...today, week };
  };

  it('hari tertentu mengikuti jadwalnya', () => {
    expect(today([onDays([4], 1)], [])).toEqual({ isDue: true, status: null, week: null });
    expect(today([onDays([5], 1)], [])).toEqual({ isDue: false, status: null, week: null });
    expect(today([onDays([4], 1)], skipped(17))).toEqual({ isDue: true, status: 'skipped', week: null });
  });

  it('mingguan muncul sampai targetnya tercapai, dan tetap tampil di hari terakhir ditandai', () => {
    const periods = [weekly(2, 1)];
    expect(today(periods, done(14))).toEqual({ isDue: true, status: null, week: { done: 1, target: 2 } });
    expect(today(periods, done(14, 15))).toEqual({ isDue: false, status: null, week: { done: 2, target: 2 } });
    expect(today(periods, done(14, 17))).toEqual({ isDue: true, status: 'done', week: { done: 2, target: 2 } });
  });

  it('jadwal yang sudah ditutup tidak muncul', () => {
    expect(today([onDays(everyDay, 1, 16)], [])).toEqual({ isDue: false, status: null, week: null });
  });
});

it('isScheduledOn memakai jadwal yang berlaku pada tanggal itu', () => {
  const periods = [onDays([1], 1, 13), weekly(3, 16)];
  const scheduled = [7, 8, 14, 15, 16, 20].filter((day) => isScheduledOn(periods, date(day)));
  expect(scheduled).toEqual([7, 16, 20]);
});
