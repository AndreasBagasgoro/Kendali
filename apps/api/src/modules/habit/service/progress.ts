import { addDays, mondayOf, weekdayOf } from '../../../core/time/calendar';

/** Jadwal selama masa berlakunya. Tepat satu dari `days` dan `timesPerWeek` terisi. */
export interface Period {
  startsOn: string;
  /** Hari terakhir berlaku; `null` berarti masih berlaku. */
  endsOn: string | null;
  days: number[] | null;
  timesPerWeek: number | null;
}

export interface Log {
  date: string;
  status: 'done' | 'skipped';
}

export interface Progress {
  streak: { count: number; unit: 'day' | 'week' };
  /** Persen, 0 sampai 100; `null` bila belum ada yang bisa dinilai. */
  consistency: number | null;
  today: { isDue: boolean; status: Log['status'] | null };
  /** Hanya untuk jadwal mingguan. */
  week: { done: number; target: number } | null;
}

type Statuses = Map<string, Log['status']>;

const CONSISTENCY_DAYS = 30;
const CONSISTENCY_WEEKS = 4;

const periodOn = (periods: Period[], date: string) =>
  periods.find(({ startsOn, endsOn }) => startsOn <= date && (endsOn === null || date <= endsOn));

const isDayScheduled = (period: Period | undefined, date: string) =>
  period?.days?.includes(weekdayOf(date)) ?? false;

/** Untuk jadwal mingguan, semua hari selama masa berlakunya bisa ditandai. */
export function isScheduledOn(periods: Period[], date: string): boolean {
  const period = periodOn(periods, date);
  return isDayScheduled(period, date) || Boolean(period?.timesPerWeek);
}

/** Hari terjadwal yang sudah lewat tanpa tanda. Pada jadwal mingguan tidak ada hari yang wajib. */
export const isMissedOn = (periods: Period[], date: string, status: Log['status'] | null, today: string): boolean =>
  !status && date < today && isDayScheduled(periodOn(periods, date), date);

const percentage = (done: number, expected: number) =>
  expected === 0 ? null : Math.round((100 * done) / expected);

function dayStreak(periods: Period[], statuses: Statuses, firstDay: string, today: string): number {
  let count = 0;
  for (let date = today; date >= firstDay; date = addDays(date, -1)) {
    const period = periodOn(periods, date);
    if (period?.timesPerWeek) break;
    const status = statuses.get(date);
    if (status === 'done') count += 1;
    // Hari ini masih bisa ditandai, jadi belum memutus.
    else if (!status && date !== today && isDayScheduled(period, date)) break;
  }
  return count;
}

function dayConsistency(periods: Period[], statuses: Statuses, today: string): number | null {
  let done = 0;
  let expected = 0;
  for (let ago = 0; ago < CONSISTENCY_DAYS; ago += 1) {
    const date = addDays(today, -ago);
    const status = statuses.get(date);
    if (!isDayScheduled(periodOn(periods, date), date)) continue;
    if (status === 'skipped' || (!status && ago === 0)) continue;
    expected += 1;
    if (status === 'done') done += 1;
  }
  return percentage(done, expected);
}

/** Hasil satu minggu, atau `null` bila tidak ada jadwal mingguan di dalamnya. */
function weekResult(periods: Period[], statuses: Statuses, monday: string) {
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const weeklyDays = days.filter((date) => periodOn(periods, date)?.timesPerWeek);
  const lastDay = weeklyDays.at(-1);
  if (!lastDay) return null;

  // Bila targetnya berubah di tengah minggu, yang terakhir yang dipakai.
  const target = periodOn(periods, lastDay)!.timesPerWeek!;
  const done = weeklyDays.filter((date) => statuses.get(date) === 'done').length;
  const isExcused = weeklyDays.length < 7 || weeklyDays.some((date) => statuses.get(date) === 'skipped');
  return { done, target, outcome: done >= target ? 'met' : isExcused ? 'excused' : 'failed' } as const;
}

function weekStreak(periods: Period[], statuses: Statuses, firstDay: string, thisMonday: string): number {
  let count = 0;
  for (let monday = thisMonday; addDays(monday, 6) >= firstDay; monday = addDays(monday, -7)) {
    const week = weekResult(periods, statuses, monday);
    if (week?.outcome === 'met') count += 1;
    else if (week?.outcome === 'failed' && monday !== thisMonday) break;

    const hasDayPeriod = Array.from({ length: 7 }, (_, index) => periodOn(periods, addDays(monday, index))).some(
      (period) => period?.days,
    );
    if (hasDayPeriod) break;
  }
  return count;
}

function weekConsistency(periods: Period[], statuses: Statuses, thisMonday: string): number | null {
  let done = 0;
  let expected = 0;
  for (let ago = 1; ago <= CONSISTENCY_WEEKS; ago += 1) {
    const week = weekResult(periods, statuses, addDays(thisMonday, -7 * ago));
    if (!week || week.outcome === 'excused') continue;
    done += Math.min(week.done, week.target);
    expected += week.target;
  }
  return percentage(done, expected);
}

/** Menghitung kemajuan sebuah habit dari seluruh jadwal dan log-nya. */
export function calculateProgress(periods: Period[], logs: Log[], today: string): Progress {
  const statuses: Statuses = new Map(logs.map(({ date, status }) => [date, status]));
  const status = statuses.get(today) ?? null;
  const firstDay = periods.reduce((first, { startsOn }) => (startsOn < first ? startsOn : first), today);
  const latest = periods.reduce((last, period) => (period.startsOn > last.startsOn ? period : last));

  if (latest.days) {
    return {
      streak: { count: dayStreak(periods, statuses, firstDay, today), unit: 'day' },
      consistency: dayConsistency(periods, statuses, today),
      today: { isDue: isScheduledOn(periods, today) || status !== null, status },
      week: null,
    };
  }

  const thisMonday = mondayOf(today);
  const thisWeek = weekResult(periods, statuses, thisMonday);
  const week = thisWeek && { done: thisWeek.done, target: thisWeek.target };
  const needsMore = isScheduledOn(periods, today) && week !== null && week.done < week.target;
  return {
    streak: { count: weekStreak(periods, statuses, firstDay, thisMonday), unit: 'week' },
    consistency: weekConsistency(periods, statuses, thisMonday),
    today: { isDue: needsMore || status !== null, status },
    week,
  };
}
