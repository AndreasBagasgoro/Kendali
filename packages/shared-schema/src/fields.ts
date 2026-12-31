import { z } from 'zod';

// Potongan yang dipakai bersama oleh beberapa skema; tidak diekspor dari paket ini.

export const bodyError = {
  required_error: 'Data wajib diisi',
  invalid_type_error: 'Format data tidak valid',
};

export const name = z
  .string({ required_error: 'Nama wajib diisi', invalid_type_error: 'Nama harus berupa teks' })
  .trim()
  .min(1, 'Nama wajib diisi')
  .max(100, 'Nama maksimal 100 karakter');

export const note = z
  .string({ invalid_type_error: 'Catatan harus berupa teks' })
  .trim()
  .max(500, 'Catatan maksimal 500 karakter')
  .nullish()
  .transform((value) => value || null);

/** Huruf kecil, supaya dua penulisan UUID yang sama tidak dianggap berbeda. */
export const id = (label: string) =>
  z
    .string({ required_error: `${label} wajib dipilih`, invalid_type_error: `${label} tidak valid` })
    .min(1, `${label} wajib dipilih`)
    .uuid(`${label} tidak valid`)
    .toLowerCase();

export const choice = <U extends string, T extends [U, ...U[]]>(label: string, values: T) =>
  z.enum(values, { errorMap: () => ({ message: `${label} tidak dikenal` }) });

export const hasChanges = (data: object) => Object.keys(data).length > 0;
export const emptyChanges = 'Isi minimal satu data yang ingin diubah';

/** Pesan untuk isian yang bentuknya ditentukan oleh `type`. */
export const unionError =
  (unknownType: string): z.ZodErrorMap =>
  (issue, context) => ({
    message:
      issue.code === 'invalid_union_discriminator'
        ? unknownType
        : context.data === undefined
          ? bodyError.required_error
          : bodyError.invalid_type_error,
  });
