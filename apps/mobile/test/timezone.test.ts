import { cityOf, timezoneOptions } from '../src/lib/timezone';

test('nama kota tanpa benua dan garis bawah', () => {
  expect(cityOf('Asia/Kuala_Lumpur')).toBe('Kuala Lumpur');
  expect(cityOf('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
});

test('zona yang sedang dipakai selalu bisa dipilih, tanpa pilihan ganda', () => {
  const values = timezoneOptions('Asia/Tokyo').map((option) => option.value);
  expect(values).toEqual(expect.arrayContaining(['Asia/Jakarta', 'Asia/Jayapura', 'Asia/Tokyo']));
  expect(new Set(values).size).toBe(values.length);
});
