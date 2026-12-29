/** Tanggal kalender (YYYY-MM-DD) di sebuah zona waktu. */
export function dateIn(timezone: string, now = new Date()): string {
  // Format tanggal bahasa Swedia sama dengan YYYY-MM-DD.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now);
}
