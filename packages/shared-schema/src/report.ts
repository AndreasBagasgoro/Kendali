import { z } from 'zod';

export const monthlyReportSchema = z.object({
  /** Kosong berarti bulan ini di zona waktu pengguna. */
  month: z
    .string()
    .regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/, 'Format bulan harus YYYY-MM')
    .refine((value) => value >= '2000-01', 'Bulan paling awal Januari 2000')
    .optional(),
});

export type MonthlyReportInput = z.infer<typeof monthlyReportSchema>;
