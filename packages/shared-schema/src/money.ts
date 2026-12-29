import { z } from 'zod';

/** Uang dikirim sebagai teks desimal, bukan angka, supaya tidak pernah dibulatkan. */
const decimal = (label: string) =>
  z
    .string({
      required_error: `${label} wajib diisi`,
      invalid_type_error: `${label} harus berupa teks`,
    })
    .min(1, `${label} wajib diisi`);

const unsigned = /^[0-9]{1,13}(\.[0-9]{1,2})?$/;
const signed = /^-?[0-9]{1,13}(\.[0-9]{1,2})?$/;
const invalid = 'Nominal harus berupa angka, maksimal 13 digit dan 2 desimal';

/** Boleh nol, tidak boleh negatif. */
export const feeSchema = decimal('Biaya admin').regex(unsigned, invalid);

/** Lebih dari nol. */
export const moneySchema = decimal('Nominal')
  .regex(unsigned, invalid)
  .refine((value) => /[1-9]/.test(value), 'Nominal harus lebih dari 0');

/** Saldo sebuah akun, boleh nol atau negatif. */
export const balanceSchema = decimal('Saldo').regex(signed, invalid);
