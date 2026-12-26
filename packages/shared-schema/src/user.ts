import { z } from 'zod';

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('id-ID', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const updateProfileSchema = z
  .object(
    {
      name: z.string().trim().min(1, 'Nama wajib diisi').max(120, 'Nama maksimal 120 karakter'),
      avatarUrl: z.string().url('URL avatar tidak valid'),
      currency: z.string().regex(/^[A-Z]{3}$/, 'Mata uang harus 3 huruf besar, misalnya IDR'),
      timezone: z.string().max(50).refine(isTimezone, 'Zona waktu tidak dikenal'),
    },
    { required_error: 'Data wajib diisi', invalid_type_error: 'Format data tidak valid' },
  )
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Isi minimal satu data yang ingin diubah');

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;