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

/** Bagian seseorang dalam sebuah tagihan, boleh nol. */
export const shareSchema = decimal('Bagian').regex(unsigned, invalid);

/** Nominal dalam sen. Dihitung dengan BigInt supaya tidak pernah dibulatkan. */
export function toCents(amount: string): bigint {
  const [whole, fraction = ''] = amount.split('.');
  return BigInt(whole + fraction.padEnd(2, '0'));
}

/** Kebalikan `toCents`, untuk nominal yang tidak negatif; ",00" tidak ditulis. */
export function fromCents(cents: bigint): string {
  const digits = cents.toString().padStart(3, '0');
  const [whole, fraction] = [digits.slice(0, -2), digits.slice(-2)];
  return fraction === '00' ? whole : `${whole}.${fraction}`;
}

/** Misalnya "Rp95.000" atau "Rp0,50", untuk pesan kesalahan. */
export function toRupiah(cents: bigint): string {
  const [whole, fraction] = fromCents(cents).split('.');
  const grouped = whole.replace(/\B(?=([0-9]{3})+$)/g, '.');
  return `Rp${grouped}${fraction ? `,${fraction}` : ''}`;
}

/**
 * Membagi rata ke rupiah penuh; sisanya ditanggung pembayar.
 * `null` bila totalnya terlalu kecil untuk dibagi.
 */
export function splitEvenly(total: string, people: number): { share: string; payerShare: string } | null {
  const cents = toCents(total);
  const share = (cents / BigInt(people * 100)) * BigInt(100);
  if (share === BigInt(0)) return null;
  return { share: fromCents(share), payerShare: fromCents(cents - share * BigInt(people - 1)) };
}
