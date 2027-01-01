import { z } from 'zod';
import { bodyError, choice, emptyChanges, hasChanges, id, name, note, unionError } from './fields';
import { balanceSchema, feeSchema, moneySchema } from './money';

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
  note,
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
    { errorMap: unionError('Jenis transaksi tidak dikenal') },
  )
  .refine((data) => data.type !== 'transfer' || data.accountId !== data.toAccountId, {
    message: 'Akun tujuan harus berbeda dari akun asal',
    path: ['toAccountId'],
  });

/** clientRequestId dibuat ponsel sekali per transaksi, supaya kiriman ulang tidak tercatat dua kali. */
export const createTransactionSchema = transactionInputSchema.and(
  z.object({ clientRequestId: id('Kode permintaan') }),
);

const transactionIds = z
  .array(id('Transaksi'), { required_error: 'Pilih minimal satu transaksi', invalid_type_error: 'Transaksi tidak valid' })
  .min(1, 'Pilih minimal satu transaksi')
  .max(100, 'Maksimal 100 transaksi sekali ubah');

export const bulkTransactionSchema = z.discriminatedUnion(
  'action',
  [
    z.object({ action: z.literal('category'), transactionIds, categoryId: id('Kategori') }),
    z.object({ action: z.literal('delete'), transactionIds }),
  ],
  { errorMap: unionError('Tindakan tidak dikenal') },
);

const period = { from: dateSchema.optional(), to: dateSchema.optional() };
const isOrdered = ({ from, to }: { from?: string; to?: string }) => !from || !to || from <= to;
const wrongOrder = { message: 'Tanggal awal harus sebelum tanggal akhir', path: ['from'] };

const transactionFilter = {
  ...period,
  accountId: id('Akun').optional(),
  categoryId: id('Kategori').optional(),
  type: choice('Jenis transaksi', ['income', 'expense', 'transfer', 'adjustment', 'debt']).optional(),
};

export const exportTransactionsSchema = z.object(transactionFilter).refine(isOrdered, wrongOrder);

export const listTransactionsSchema = z
  .object({
    ...transactionFilter,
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
export type BulkTransactionInput = z.infer<typeof bulkTransactionSchema>;
export type ExportTransactionsInput = z.infer<typeof exportTransactionsSchema>;
export type SummaryInput = z.infer<typeof summarySchema>;
export type AccountType = (typeof accountTypes)[number];
export type CategoryIcon = (typeof categoryIcons)[number];
