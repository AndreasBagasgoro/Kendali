import { queryClient } from './query-client';

/**
 * Memuat ulang semua data berawalan `prefix` setelah sebuah perubahan, juga bila gagal: server
 * mungkin sudah menyimpannya walau balasannya tidak sampai, dan pengguna bisa mengira belum tercatat.
 */
export async function thenRefresh<T>(prefix: string, change: Promise<T>): Promise<T> {
  try {
    return await change;
  } finally {
    void queryClient.invalidateQueries({ queryKey: [prefix] });
  }
}

/** Menampilkan data yang baru disimpan di `[prefix, list]` tanpa menunggu daftarnya dimuat ulang. */
export function saveTo<K extends string, T extends Record<K, string>>(
  prefix: string,
  list: string,
  key: K,
  request: Promise<T>,
): Promise<void> {
  async function show() {
    const saved = await request;
    queryClient.setQueryData<T[]>([prefix, list], (items) => {
      if (!items) return undefined;
      const isKnown = items.some((item) => item[key] === saved[key]);
      return isKnown ? items.map((item) => (item[key] === saved[key] ? saved : item)) : [...items, saved];
    });
  }
  return thenRefresh(prefix, show());
}

/** Kode acak berbentuk UUID v4. Hanya penanda kiriman ulang, bukan rahasia. */
export const newRequestId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (letter) => {
    const random = Math.floor(Math.random() * 16);
    return (letter === 'x' ? random : (random % 4) + 8).toString(16);
  });
