import {
  createHabitSchema,
  habitLogSchema,
  monthSchema,
  scheduleSchema,
  updateHabitSchema,
} from '@kendali/shared-schema';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

const daily = { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] };
const habit = {
  name: 'Jalan pagi',
  icon: 'walk',
  schedule: daily,
  clientRequestId: '0b8f6f8e-3c1d-4b8e-9a59-0c1f5f1f7a01',
};

const message = (schema: z.ZodTypeAny, value: unknown) =>
  schema.safeParse(value).error?.issues[0].message;

describe('jadwal', () => {
  it('hari diurutkan dan tidak berulang', () => {
    expect(scheduleSchema.parse({ type: 'days', days: [5, 1, 1] })).toEqual({ type: 'days', days: [1, 5] });
  });

  it('menerima 1 sampai 6 kali seminggu', () => {
    for (const times of [1, 6]) {
      expect(scheduleSchema.parse({ type: 'weekly', times })).toEqual({ type: 'weekly', times });
    }
  });

  it.each([
    [{ type: 'days', days: [] }, 'Pilih minimal satu hari'],
    [{ type: 'days' }, 'Pilih minimal satu hari'],
    [{ type: 'days', days: [0] }, 'Hari tidak dikenal'],
    [{ type: 'days', days: [8] }, 'Hari tidak dikenal'],
    [{ type: 'days', days: [1.5] }, 'Hari tidak dikenal'],
    [{ type: 'days', days: ['1'] }, 'Hari tidak dikenal'],
    [{ type: 'weekly', times: 0 }, 'Pilih 1 sampai 6 kali seminggu'],
    [{ type: 'weekly', times: 7 }, 'Pilih 1 sampai 6 kali seminggu'],
    [{ type: 'weekly', times: 2.5 }, 'Pilih 1 sampai 6 kali seminggu'],
    [{ type: 'weekly' }, 'Pilih 1 sampai 6 kali seminggu'],
    [{ type: 'monthly' }, 'Jenis jadwal tidak dikenal'],
    ['setiap hari', 'Format data tidak valid'],
  ])('menolak %j', (value, expected) => {
    expect(message(scheduleSchema, value)).toBe(expected);
  });
});

describe('habit', () => {
  it('menerima habit yang lengkap dan merapikan namanya', () => {
    expect(createHabitSchema.parse({ ...habit, name: '  Jalan pagi ' })).toEqual(habit);
  });

  it.each([
    [{ name: '  ' }, 'Nama wajib diisi'],
    [{ name: 'a'.repeat(101) }, 'Nama maksimal 100 karakter'],
    [{ icon: 'roket' }, 'Ikon tidak dikenal'],
    [{ schedule: undefined }, 'Data wajib diisi'],
    [{ clientRequestId: 'abc' }, 'Kode permintaan tidak valid'],
  ])('menolak %j', (change, expected) => {
    expect(message(createHabitSchema, { ...habit, ...change })).toBe(expected);
  });

  it('perubahan harus berisi minimal satu data yang dikenal', () => {
    expect(updateHabitSchema.parse({ isArchived: true })).toEqual({ isArchived: true });
    expect(updateHabitSchema.parse({ schedule: { type: 'weekly', times: 3 } })).toEqual({
      schedule: { type: 'weekly', times: 3 },
    });
    expect(message(updateHabitSchema, {})).toBe('Isi minimal satu data yang ingin diubah');
    expect(message(updateHabitSchema, { clientRequestId: habit.clientRequestId })).toBe(
      'Isi minimal satu data yang ingin diubah',
    );
  });
});

it('log hanya bisa selesai atau dilewati; terlewat dihitung, bukan dikirim', () => {
  for (const status of ['done', 'skipped']) expect(habitLogSchema.parse({ status })).toEqual({ status });
  expect(message(habitLogSchema, { status: 'missed' })).toBe('Status tidak dikenal');
});

describe('bulan', () => {
  it('menerima YYYY-MM', () => {
    expect(monthSchema.parse({ month: '2026-12' })).toEqual({ month: '2026-12' });
  });

  it.each(['2026-13', '2026-00', '2026-1', '2026-12-01', '1999-12', ''])('menolak %j', (month) => {
    expect(monthSchema.safeParse({ month }).success).toBe(false);
  });
});
