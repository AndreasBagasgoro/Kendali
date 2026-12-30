// Tanggal kalender berbentuk YYYY-MM-DD, tanpa jam dan zona waktu. Urutannya sama dengan urutan teksnya.

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  const result = utc(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** 1 (Senin) sampai 7 (Minggu). */
export const weekdayOf = (date: string): number => utc(date).getUTCDay() || 7;

/** Hari Senin di minggu yang sama. */
export const mondayOf = (date: string): string => addDays(date, 1 - weekdayOf(date));
