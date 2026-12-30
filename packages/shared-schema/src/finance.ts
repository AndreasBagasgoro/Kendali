import { z } from 'zod';
import { balanceSchema, feeSchema, moneySchema } from './money';

const bodyError = {
  required_error: 'Data wajib diisi',
  invalid_type_error: 'Format data tidak valid',
};

const name = z
  .string({ required_error: 'Nama wajib diisi', invalid_type_error: 'Nama harus berupa teks' })
  .trim()
  .min(1, 'Nama wajib diisi')
  .max(100, 'Nama maksimal 100 karakter');

/** Huruf kecil, supaya dua penulisan UUID yang sama tidak dianggap berbeda. */
const id = (label: string) =>
  z
    .string({ required_error: `${label} wajib dipilih`, invalid_type_error: `${label} tidak valid` })
    .min(1, `${label} wajib dipilih`)
    .uuid(`${label} tidak valid`)
    .toLowerCase();

const choice = <U extends string, T extends [U, ...U[]]>(label: string, values: T) =>
  z.enum(values, { errorMap: () => ({ message: `${label} tidak dikenal` }) });

const hasChanges = (data: object) => Object.keys(data).length > 0;
const emptyChanges = 'Isi minimal satu data yang ingin diubah';

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Tanggal kalender tanpa jam, misalnya "2026-12-30". */
export const dateSchema = z
  .string({ required_error: 'Tanggal wajib diisi', invalid_type_error: 'Tanggal harus berupa teks' })
  .regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, 'Format tanggal harus YYYY-MM-DD')
  .refine(isRealDate, 'Tanggal tidak valid')
  .refine((value) => value >= '2000-01-01', 'Tanggal paling awal 1 Januari 2000');

// Akun
export const accountTypes = ['cash', 'bank', 'ewallet', 'other'] as const;
const accountType = choice('Jenis akun', [...accountTypes]);

export const createAccountSchema = z.object(
  { name, type: accountType, initialBalance: balanceSchema.default('0') },
  bodyError,
);

export const updateAccountSchema = z
  .object(
    { name, type: accountType, isArchived: z.boolean({ invalid_type_error: 'Status arsip tidak valid' }) },
    bodyError,
  )
  .partial()
  .refine(hasChanges, emptyChanges);

export const adjustBalanceSchema = z.object({ actualBalance: balanceSchema }, bodyError);

// Kategori
/** Nama ikon; gambarnya ditentukan oleh aplikasi. */
export const categoryIcons = [
  'food',
  'transport',
  'shopping',
  'bill',
  'health',
  'fun',
  'education',
  'salary',
  'bonus',
  'gift',
  'other',
] as const;

const categoryLook = {
  icon: choice('Ikon', [...categoryIcons]),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus berformat #RRGGBB'),
};

export const createCategorySchema = z.object(
  {
    name,
    type: choice('Jenis kategori', ['income', 'expense']),
    icon: categoryLook.icon.optional(),
    color: categoryLook.color.optional(),
  },
  bodyError,
);

export const updateCategorySchema = z
  .object({ name, ...categoryLook }, bodyError)
  .partial()
  .refine(hasChanges, emptyChanges);

export const deleteCategorySchema = z.object({ moveTo: id('Kategori pengganti').optional() });

// Transaksi
const common = {
  accountId: id('Akun'),
  amount: moneySchema,
  txDate: dateSchema,
  note: z
    .string({ invalid_type_error: 'Catatan harus berupa teks' })
    .trim()
    .max(500, 'Catatan maksimal 500 karakter')
    .nullish()
    .transform((value) => value || null),
};

export const transactionInputSchema = z
  .discriminatedUnion(
    'type',
    [
      z.object({ type: z.literal('income'), ...common, categoryId: id('Kategori') }),
      z.object({ type: z.literal('expense'), ...common, categoryId: id('Kategori') }),
      z.object({
        type: z.literal('transfer'),
        ...common,
        toAccountId: id('Akun tujuan'),
        feeAmount: feeSchema.default('0'),
      }),
    ],
    {
      errorMap: (issue, context) => ({
        message:
          issue.code === 'invalid_union_discriminator'
            ? 'Jenis transaksi tidak dikenal'
            : context.data === undefined
              ? bodyError.required_error
              : bodyError.invalid_type_error,
      }),
    },
  )
  .refine((data) => data.type !== 'transfer' || data.accountId !== data.toAccountId, {
    message: 'Akun tujuan harus berbeda dari akun asal',
    path: ['toAccountId'],
  });

/** clientRequestId dibuat ponsel sekali per transaksi, supaya kiriman ulang tidak tercatat dua kali. */
export const createTransactionSchema = transactionInputSchema.and(
  z.object({ clientRequestId: id('Kode permintaan') }),
);

const period = { from: dateSchema.optional(), to: dateSchema.optional() };
const isOrdered = ({ from, to }: { from?: string; to?: string }) => !from || !to || from <= to;
const wrongOrder = { message: 'Tanggal awal harus sebelum tanggal akhir', path: ['from'] };

export const listTransactionsSchema = z
  .object({
    ...period,
    accountId: id('Akun').optional(),
    categoryId: id('Kategori').optional(),
    type: choice('Jenis transaksi', ['income', 'expense', 'transfer', 'adjustment']).optional(),
    cursor: z.string().max(200, 'Penanda halaman tidak valid').optional(),
    limit: z.coerce
      .number({ invalid_type_error: 'Limit harus berupa angka' })
      .int('Limit harus bilangan bulat')
      .min(1, 'Limit minimal 1')
      .max(100, 'Limit maksimal 100')
      .default(30),
  })
  .refine(isOrdered, wrongOrder);

export const summarySchema = z.object(period).refine(isOrdered, wrongOrder);

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type AdjustBalanceInput = z.infer<typeof adjustBalanceSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type TransactionInput = z.infer<typeof transactionInputSchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type ListTransactionsInput = z.infer<typeof listTransactionsSchema>;
export type SummaryInput = z.infer<typeof summarySchema>;
export type AccountType = (typeof accountTypes)[number];
export type CategoryIcon = (typeof categoryIcons)[number];
