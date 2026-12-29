const indonesian: Record<string, string> = {
  'Asia/Jakarta': 'Jakarta (WIB)',
  'Asia/Makassar': 'Makassar (WITA)',
  'Asia/Jayapura': 'Jayapura (WIT)',
};

/** "Asia/Kuala_Lumpur" menjadi "Kuala Lumpur". */
export const cityOf = (timezone: string) =>
  (timezone.split('/').pop() ?? timezone).replace(/_/g, ' ');

/** Tiga zona Indonesia, ditambah zona yang sedang dipakai dan zona ponsel bila berbeda. */
export function timezoneOptions(current: string) {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = [...new Set([...Object.keys(indonesian), current, device])].filter(Boolean);
  return zones.map((value) => ({ value, label: indonesian[value] ?? cityOf(value) }));
}

/** Tanggal hari ini menurut zona waktu pengguna, misalnya "Minggu, 20 Desember". */
export const todayIn = (timezone: string, now = new Date()) =>
  new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: timezone,
  }).format(now);
