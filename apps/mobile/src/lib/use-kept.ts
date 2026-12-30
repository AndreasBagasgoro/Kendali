import { useState } from 'react';

/** Nilai terakhir yang ada: data yang baru dihapus tetap digambar sampai layarnya selesai tertutup. */
export function useKept<T>(value: T | undefined): T | undefined {
  const [kept, setKept] = useState(value);
  if (value !== undefined && value !== kept) setKept(value);
  return value ?? kept;
}
