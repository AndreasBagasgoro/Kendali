/** Tanggal hari ini menurut zona waktu pengguna, dalam bentuk YYYY-MM-DD. */
export function todayDate(timezone: string, now = new Date()): string {
  const [month, day, year] = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: timezone,
  })
    .format(now)
    .split('/');
  return `${year}-${month}-${day}`;
}

/** "2026-12-19" menjadi "19 Des", ditambah tahunnya bila bukan tahun ini. */
export const shortDate = (date: string, today: string): string =>
  new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  const result = utc(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** "19 Desember 2026" */
export const fullDate = (date: string): string =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' }).format(utc(date));

/** "Hari ini", "Kemarin", atau "19 Desember", ditambah tahunnya bila bukan tahun ini. */
export function longDate(date: string, today: string): string {
  if (date === today) return 'Hari ini';
  if (date === addDays(today, -1)) return 'Kemarin';
  const isThisYear = date.slice(0, 4) === today.slice(0, 4);
  return isThisYear ? fullDate(date).replace(/ \d{4}$/, '') : fullDate(date);
}

/** Bulan ditulis YYYY-MM. */
export function shiftMonth(month: string, count: number): string {
  const result = utc(`${month}-01`);
  result.setUTCMonth(result.getUTCMonth() + count);
  return result.toISOString().slice(0, 7);
}

/** Isi kalender yang dimulai hari Senin; `null` untuk kotak kosong sebelum tanggal 1. */
export function monthCells(month: string): (string | null)[] {
  const first = `${month}-01`;
  const blanks = (utc(first).getUTCDay() + 6) % 7;
  const length = Number(addDays(`${shiftMonth(month, 1)}-01`, -1).slice(8));
  return [...Array<null>(blanks).fill(null), ...Array.from({ length }, (_, day) => addDays(first, day))];
}
