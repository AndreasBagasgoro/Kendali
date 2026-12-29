import { shortDate, todayDate } from '../src/lib/date';

test('hari ini mengikuti zona waktu pengguna', () => {
  const now = new Date('2026-12-31T16:30:00Z');
  expect(todayDate('Asia/Jakarta', now)).toBe('2026-12-31');
  expect(todayDate('Asia/Jayapura', now)).toBe('2027-01-01');
});

test('tanggal pendek menyebut tahun hanya bila berbeda dari sekarang', () => {
  expect(shortDate('2026-12-01', '2026-12-30')).toBe('1 Des');
  expect(shortDate('2025-12-01', '2026-12-30')).toBe('1 Des 2025');
});
