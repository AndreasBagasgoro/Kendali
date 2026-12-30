import { z } from 'zod';
import { bodyError, choice, emptyChanges, hasChanges, id, name, unionError } from './fields';

const unknownDay = 'Hari tidak dikenal';
const noDays = 'Pilih minimal satu hari';
const wrongTimes = 'Pilih 1 sampai 6 kali seminggu';

/** 1 (Senin) sampai 7 (Minggu). */
const day = z.number({ invalid_type_error: unknownDay }).int(unknownDay).min(1, unknownDay).max(7, unknownDay);

/** Hari tertentu (setiap hari berarti ketujuhnya), atau beberapa kali seminggu dengan hari bebas. */
export const scheduleSchema = z.discriminatedUnion(
  'type',
  [
    z.object({
      type: z.literal('days'),
      days: z
        .array(day, { required_error: noDays, invalid_type_error: unknownDay })
        .min(1, noDays)
        .max(7, unknownDay)
        .transform((days) => [...new Set(days)].sort()),
    }),
    z.object({
      type: z.literal('weekly'),
      times: z
        .number({ required_error: wrongTimes, invalid_type_error: wrongTimes })
        .int(wrongTimes)
        .min(1, wrongTimes)
        .max(6, wrongTimes),
    }),
  ],
  { errorMap: unionError('Jenis jadwal tidak dikenal') },
);

/** Nama ikon; gambarnya ditentukan oleh aplikasi. */
export const habitIcons = [
  'exercise',
  'walk',
  'read',
  'study',
  'write',
  'water',
  'food',
  'sleep',
  'health',
  'worship',
  'clean',
  'other',
] as const;

const habit = { name, icon: choice('Ikon', [...habitIcons]), schedule: scheduleSchema };

/** clientRequestId dibuat ponsel sekali per habit, supaya kiriman ulang tidak membuat habit ganda. */
export const createHabitSchema = z.object({ ...habit, clientRequestId: id('Kode permintaan') }, bodyError);

export const updateHabitSchema = z
  .object({ ...habit, isArchived: z.boolean({ invalid_type_error: 'Status arsip tidak valid' }) }, bodyError)
  .partial()
  .refine(hasChanges, emptyChanges);

export const habitLogSchema = z.object({ status: choice('Status', ['done', 'skipped']) }, bodyError);

/** Bulan kalender, misalnya "2026-12". */
export const monthSchema = z.object({
  month: z
    .string({ required_error: 'Bulan wajib diisi', invalid_type_error: 'Bulan harus berupa teks' })
    .regex(/^[2-9][0-9]{3}-(0[1-9]|1[0-2])$/, 'Format bulan harus YYYY-MM'),
});

export type Schedule = z.infer<typeof scheduleSchema>;
export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;
export type HabitIcon = (typeof habitIcons)[number];
