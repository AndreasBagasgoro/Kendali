import { cityOf, timezoneOptions, todayIn } from '../src/lib/timezone';

test('nama kota tanpa benua dan garis bawah', () => {
  expect(cityOf('Asia/Kuala_Lumpur')).toBe('Kuala Lumpur');
  expect(cityOf('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
});

test('zona yang sedang dipakai selalu bisa dipilih, tanpa pilihan ganda', () => {
  const values = timezoneOptions('Asia/Tokyo').map((option) => option.value);
  expect(values).toEqual(expect.arrayContaining(['Asia/Jakarta', 'Asia/Jayapura', 'Asia/Tokyo']));
  expect(new Set(values).size).toBe(values.length);
});

test('tanggal mengikuti zona pengguna, bukan zona ponsel', () => {
  const now = new Date('2026-12-20T16:30:00Z');
  expect(todayIn('Asia/Jakarta', now)).toBe('Minggu, 20 Desember');
  expect(todayIn('Asia/Jayapura', now)).toBe('Senin, 21 Desember');
});
