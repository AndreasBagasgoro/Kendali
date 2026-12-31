import { z } from 'zod';
import { bodyError, choice, id, name, note, unionError } from './fields';
import { dateSchema } from './finance';
import { moneySchema, shareSchema, toCents, toRupiah } from './money';

export const MAX_SPLIT_PEOPLE = 20;

const clientRequestId = id('Kode permintaan');

export const contactSchema = z.object({ name }, bodyError);

// Utang-piutang
const debtFields = {
  contactId: id('Teman'),
  amount: moneySchema,
  txDate: dateSchema,
  /** `null`: uangnya sudah berpindah sebelum dicatat, jadi saldo tidak berubah. */
  accountId: id('Akun').nullable(),
  dueDate: dateSchema.nullish().transform((value) => value ?? null),
  note,
};

const isDueInOrder = ({ dueDate, txDate }: { dueDate: string | null; txDate: string }) =>
  !dueDate || dueDate >= txDate;
const wrongDueDate = { message: 'Jatuh tempo tidak boleh sebelum tanggal utang', path: ['dueDate'] };

export const updateDebtSchema = z.object(debtFields, bodyError).refine(isDueInOrder, wrongDueDate);

export const createDebtSchema = z
  .object({ direction: choice('Jenis utang', ['receivable', 'payable']), ...debtFields, clientRequestId }, bodyError)
  .refine(isDueInOrder, wrongDueDate);

const paymentFields = { amount: moneySchema, txDate: dateSchema, clientRequestId };

export const paymentSchema = z.discriminatedUnion(
  'kind',
  [
    z.object({ kind: z.literal('payment'), ...paymentFields, accountId: id('Akun') }),
    z.object({ kind: z.literal('forgiven'), ...paymentFields, categoryId: id('Kategori') }),
  ],
  { errorMap: unionError('Jenis pembayaran tidak dikenal') },
);

// Split bill
export type SplitPayer = { accountId: string } | { contactId: string };

const splitFields = z.object(
  {
    title: z
      .string({ required_error: 'Keperluan wajib diisi', invalid_type_error: 'Keperluan harus berupa teks' })
      .trim()
      .min(1, 'Keperluan wajib diisi')
      .max(100, 'Keperluan maksimal 100 karakter'),
    total: moneySchema,
    txDate: dateSchema,
    categoryId: id('Kategori').nullish().transform((value) => value ?? null),
    /** Akun berarti saya yang membayar; kontak berarti teman. */
    payer: z
      .object({ accountId: id('Akun').optional(), contactId: id('Teman').optional() }, bodyError)
      .transform(({ accountId, contactId }, context): SplitPayer => {
        if (accountId && !contactId) return { accountId };
        if (contactId && !accountId) return { contactId };
        context.addIssue({ code: z.ZodIssueCode.custom, message: 'Pilih siapa yang membayar' });
        return z.NEVER;
      }),
    /** `contactId: null` adalah bagian saya. */
    shares: z.array(z.object({ contactId: id('Teman').nullable(), amount: shareSchema }, bodyError), {
      required_error: 'Pembagian wajib diisi',
      invalid_type_error: 'Format pembagian tidak valid',
    }),
  },
  bodyError,
);

/** Kesalahan pertama dalam pembagian, atau `null` bila sudah benar. */
function shareProblem({ total, categoryId, payer, shares }: z.output<typeof splitFields>): string | null {
  const friends = shares.filter((share) => share.contactId !== null);
  const mine = shares.filter((share) => share.contactId === null);
  const payerId = 'contactId' in payer ? payer.contactId : null;

  if (mine.length !== 1) return 'Bagianmu harus ada tepat satu';
  if (friends.length === 0) return 'Pilih minimal satu teman';
  if (shares.length > MAX_SPLIT_PEOPLE) return `Maksimal ${MAX_SPLIT_PEOPLE} orang, termasuk kamu`;
  if (new Set(friends.map((share) => share.contactId)).size !== friends.length) {
    return 'Setiap teman hanya bisa dipilih sekali';
  }
  if (payerId && !friends.some((share) => share.contactId === payerId)) return 'Pembayar harus ikut dalam pembagian';

  const isZero = (amount: string) => toCents(amount) === BigInt(0);
  if (payerId && isZero(mine[0].amount)) return 'Bagianmu harus lebih dari 0';
  if (friends.some((share) => share.contactId !== payerId && isZero(share.amount))) {
    return 'Bagian setiap teman harus lebih dari 0';
  }

  const difference = toCents(total) - shares.reduce((sum, share) => sum + toCents(share.amount), BigInt(0));
  if (difference > BigInt(0)) return `Jumlah bagian kurang ${toRupiah(difference)} dari total`;
  if (difference < BigInt(0)) return `Jumlah bagian lebih ${toRupiah(-difference)} dari total`;

  return isZero(mine[0].amount) || categoryId ? null : 'Kategori wajib dipilih';
}

export const splitInputSchema = splitFields.superRefine((data, context) => {
  const message = shareProblem(data);
  if (message) context.addIssue({ code: z.ZodIssueCode.custom, message, path: ['shares'] });
});

export const createSplitSchema = splitInputSchema.and(z.object({ clientRequestId }));

export type ContactInput = z.infer<typeof contactSchema>;
export type CreateDebtInput = z.infer<typeof createDebtSchema>;
export type UpdateDebtInput = z.infer<typeof updateDebtSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
export type SplitInput = z.infer<typeof splitInputSchema>;
export type CreateSplitInput = z.infer<typeof createSplitSchema>;
