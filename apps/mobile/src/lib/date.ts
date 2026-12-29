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
