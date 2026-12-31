import { dayTitle, longDate, monthCells, shiftMonth, shortDate, todayDate, weekdayDate } from '../src/lib/date';

test('hari ini mengikuti zona waktu pengguna', () => {
  const now = new Date('2026-12-31T16:30:00Z');
  expect(todayDate('Asia/Jakarta', now)).toBe('2026-12-31');
  expect(todayDate('Asia/Jayapura', now)).toBe('2027-01-01');
});

test('tanggal pendek menyebut tahun hanya bila berbeda dari sekarang', () => {
  expect(shortDate('2026-12-01', '2026-12-30')).toBe('1 Des');
  expect(shortDate('2025-12-01', '2026-12-30')).toBe('1 Des 2025');
});

test('tanggal ditulis relatif untuk hari ini dan kemarin', () => {
  expect(longDate('2027-01-01', '2027-01-01')).toBe('Hari ini');
  expect(longDate('2026-12-31', '2027-01-01')).toBe('Kemarin');
  expect(longDate('2027-01-01', '2027-02-01')).toBe('1 Januari');
  expect(longDate('2026-12-30', '2027-01-01')).toBe('30 Desember 2026');
});

test('kalender dimulai hari Senin dan memuat semua tanggal bulan itu', () => {
  const december = monthCells('2026-12');
  expect(december.slice(0, 2)).toEqual([null, '2026-12-01']);
  expect(december.at(-1)).toBe('2026-12-31');
  expect(monthCells('2028-02').filter(Boolean)).toHaveLength(29);
  expect(monthCells('2026-02').slice(0, 6)).toEqual([null, null, null, null, null, null]);
});

test('berpindah bulan melewati pergantian tahun', () => {
  expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
});

test('judul hari memakai nama hari, dan tahun bila bukan tahun ini', () => {
  expect(dayTitle('2026-12-20', '2026-12-20')).toBe('Hari ini, 20 Desember');
  expect(dayTitle('2026-12-19', '2026-12-20')).toBe('Sabtu, 19 Desember');
  expect(dayTitle('2025-12-31', '2026-12-20')).toBe('Rabu, 31 Desember 2025');
});

test('tanggal lengkap dengan nama harinya', () => {
  expect(weekdayDate('2026-12-20')).toBe('Minggu, 20 Desember');
});
