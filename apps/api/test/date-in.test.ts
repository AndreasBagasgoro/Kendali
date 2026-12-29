import { expect, it } from 'vitest';
import { dateIn } from '../src/core/time/date-in';

it('tanggal mengikuti zona waktu pengguna', () => {
  const now = new Date('2026-12-30T16:00:00Z');
  expect(dateIn('Asia/Jakarta', now)).toBe('2026-12-30');
  expect(dateIn('Asia/Jayapura', now)).toBe('2026-12-31');
});
