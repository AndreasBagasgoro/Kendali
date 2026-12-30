import {
  adjustBalanceSchema,
  createAccountSchema,
  createCategorySchema,
  createTransactionSchema,
  listTransactionsSchema,
  moneySchema,
  summarySchema,
  transactionInputSchema,
  updateAccountSchema,
  updateCategorySchema,
} from '@kendali/shared-schema';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

const id = '0b8f6f8e-3c1d-4b8e-9a59-0c1f5f1f7a01';
const otherId = '0b8f6f8e-3c1d-4b8e-9a59-0c1f5f1f7a02';
const expense = { type: 'expense', accountId: id, categoryId: otherId, amount: '25000', txDate: '2026-12-30' };
const transfer = { type: 'transfer', accountId: id, toAccountId: otherId, amount: '100000', txDate: '2026-12-30' };

const message = (schema: z.ZodTypeAny, value: unknown) =>
  schema.safeParse(value).error?.issues[0].message;

describe('nominal', () => {
  it.each(['150000', '0.01', '150000.5', '9999999999999.99'])('menerima %s', (value) => {
    expect(moneySchema.parse(value)).toBe(value);
  });

  it.each(['0', '0.00', '-5', '1.234', '1e5', '12345678901234', '1,5', ' 5', '', 'NaN', '٥', '5\n'])(
    'menolak %j',
    (value) => {
      expect(moneySchema.safeParse(value).success).toBe(false);
    },
  );

  it('menolak angka JavaScript agar tidak ada pembulatan', () => {
    expect(message(moneySchema, 150000)).toBe('Nominal harus berupa teks');
  });

  it('saldo boleh nol dan negatif', () => {
    for (const actualBalance of ['0', '-50000.25', '85000']) {
      expect(adjustBalanceSchema.parse({ actualBalance })).toEqual({ actualBalance });
    }
  });
});

describe('tanggal', () => {
  it.each(['2026-02-30', '2026-13-01', '30-12-2026', '1999-12-31', '2026-12-30T00:00:00Z', ''])(
    'menolak %j',
    (txDate) => {
      expect(transactionInputSchema.safeParse({ ...expense, txDate }).success).toBe(false);
    },
  );

  it('menerima 29 Februari pada tahun kabisat', () => {
    expect(transactionInputSchema.safeParse({ ...expense, txDate: '2028-02-29' }).success).toBe(true);
  });
});

describe('akun dan kategori', () => {
  it('saldo awal akun bawaannya 0', () => {
    expect(createAccountSchema.parse({ name: ' BCA ', type: 'bank' })).toEqual({
      name: 'BCA',
      type: 'bank',
      initialBalance: '0',
    });
  });

  it('menjelaskan jenis yang tidak dikenal dalam bahasa Indonesia', () => {
    expect(message(createAccountSchema, { name: 'BCA', type: 'kripto' })).toBe('Jenis akun tidak dikenal');
    expect(message(createCategorySchema, { name: 'Kopi', type: 'x' })).toBe('Jenis kategori tidak dikenal');
    expect(message(transactionInputSchema, { ...expense, type: 'x' })).toBe('Jenis transaksi tidak dikenal');
  });

  it('perubahan harus berisi minimal satu data', () => {
    expect(updateAccountSchema.safeParse({}).success).toBe(false);
    expect(updateCategorySchema.safeParse({ type: 'income' }).success).toBe(false);
    expect(updateAccountSchema.parse({ isArchived: true })).toEqual({ isArchived: true });
  });

  it('saldo yang dikosongkan dijelaskan sebagai wajib diisi', () => {
    expect(message(adjustBalanceSchema, { actualBalance: '' })).toBe('Saldo wajib diisi');
  });

  it('nama tidak boleh hanya spasi', () => {
    expect(message(createCategorySchema, { name: '  ', type: 'expense' })).toBe('Nama wajib diisi');
  });
});

describe('transaksi', () => {
  it('membuang kolom yang bukan milik jenisnya', () => {
    expect(transactionInputSchema.parse({ ...expense, toAccountId: id, feeAmount: '5' })).toEqual({
      ...expense,
      note: null,
    });
  });

  it('transfer tanpa biaya admin berarti biaya 0', () => {
    expect(transactionInputSchema.parse(transfer)).toEqual({ ...transfer, feeAmount: '0', note: null });
  });

  it('menolak transfer ke akun yang sama', () => {
    expect(message(transactionInputSchema, { ...transfer, toAccountId: id })).toBe(
      'Akun tujuan harus berbeda dari akun asal',
    );
    // UUID tidak membedakan huruf besar.
    expect(transactionInputSchema.safeParse({ ...transfer, toAccountId: id.toUpperCase() }).success).toBe(false);
  });

  it('kategori wajib dipilih', () => {
    expect(message(transactionInputSchema, { ...expense, categoryId: undefined })).toBe('Kategori wajib dipilih');
    expect(message(transactionInputSchema, { ...expense, categoryId: '' })).toBe('Kategori wajib dipilih');
  });

  it('catatan maksimal 500 karakter; catatan kosong disimpan sebagai null', () => {
    expect(transactionInputSchema.safeParse({ ...expense, note: 'a'.repeat(501) }).success).toBe(false);
    expect(transactionInputSchema.parse({ ...expense, note: '  ' }).note).toBeNull();
    expect(transactionInputSchema.parse({ ...expense, note: ' kopi ' }).note).toBe('kopi');
  });

  it('transaksi baru wajib membawa clientRequestId', () => {
    expect(createTransactionSchema.safeParse(expense).success).toBe(false);
    expect(createTransactionSchema.parse({ ...expense, clientRequestId: id })).toEqual({
      ...expense,
      note: null,
      clientRequestId: id,
    });
    expect(
      createTransactionSchema.safeParse({ ...transfer, toAccountId: id, clientRequestId: id }).success,
    ).toBe(false);
  });
});

describe('filter riwayat', () => {
  it('membaca limit dari teks URL', () => {
    expect(listTransactionsSchema.parse({})).toEqual({ limit: 30 });
    expect(listTransactionsSchema.parse({ limit: '100', type: 'transfer' })).toEqual({ limit: 100, type: 'transfer' });
  });

  it.each([{ limit: '0' }, { limit: '101' }, { limit: 'abc' }, { accountId: 'x' }, { type: 'transfer_in' }])(
    'menolak %j',
    (query) => {
      expect(listTransactionsSchema.safeParse(query).success).toBe(false);
    },
  );

  it('menolak rentang tanggal yang terbalik', () => {
    const range = { from: '2026-12-31', to: '2026-12-01' };
    expect(message(listTransactionsSchema, range)).toBe('Tanggal awal harus sebelum tanggal akhir');
    expect(summarySchema.safeParse(range).success).toBe(false);
    expect(summarySchema.safeParse({ from: range.to, to: range.to }).success).toBe(true);
  });
});
