import {
  contactSchema,
  createDebtSchema,
  createSplitSchema,
  listTransactionsSchema,
  paymentSchema,
  splitEvenly,
  updateDebtSchema,
} from '@kendali/shared-schema';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

const uuid = (n: number) => `0b8f6f8e-3c1d-4b8e-9a59-${String(n).padStart(12, '0')}`;
const message = (schema: z.ZodTypeAny, value: unknown) => schema.safeParse(value).error?.issues[0].message;

describe('bagi rata', () => {
  it.each([
    ['300000', 3, '100000', '100000'],
    ['100000', 3, '33333', '33334'],
    ['100000.50', 2, '50000', '50000.50'],
    ['3', 3, '1', '1'],
    ['9999999999999.99', 2, '4999999999999', '5000000000000.99'],
  ])('%s untuk %i orang', (total, people, share, payerShare) => {
    expect(splitEvenly(total, people)).toEqual({ share, payerShare });
  });

  it('menolak total yang terlalu kecil', () => {
    expect(splitEvenly('2', 3)).toBeNull();
  });
});

describe('kontak dan utang', () => {
  const debt = {
    direction: 'receivable',
    contactId: uuid(1),
    amount: '50000',
    txDate: '2026-12-20',
    accountId: uuid(2),
    clientRequestId: uuid(3),
  };

  it('nama kontak dirapikan dan wajib', () => {
    expect(contactSchema.parse({ name: ' Sari ' })).toEqual({ name: 'Sari' });
    expect(message(contactSchema, { name: ' ' })).toBe('Nama wajib diisi');
  });

  it('jatuh tempo dan keperluan boleh kosong; akun kosong berarti utang lama', () => {
    expect(createDebtSchema.parse({ ...debt, accountId: null })).toEqual({
      ...debt,
      accountId: null,
      dueDate: null,
      note: null,
    });
  });

  it.each([
    [{ accountId: undefined }, 'Akun wajib dipilih'],
    [{ contactId: undefined }, 'Teman wajib dipilih'],
    [{ amount: '0' }, 'Nominal harus lebih dari 0'],
    [{ direction: 'gift' }, 'Jenis utang tidak dikenal'],
    [{ dueDate: '2026-12-19' }, 'Jatuh tempo tidak boleh sebelum tanggal utang'],
  ])('menolak %j', (change, expected) => {
    expect(message(createDebtSchema, { ...debt, ...change })).toBe(expected);
  });

  it('perubahan memeriksa jatuh tempo yang sama', () => {
    expect(message(updateDebtSchema, { ...debt, dueDate: '2026-12-19' })).toBe(
      'Jatuh tempo tidak boleh sebelum tanggal utang',
    );
  });
});

it('pelunasan perlu akun, pengikhlasan perlu kategori', () => {
  const base = { amount: '5000', txDate: '2026-12-20', clientRequestId: uuid(3) };
  expect(message(paymentSchema, { ...base, kind: 'payment' })).toBe('Akun wajib dipilih');
  expect(message(paymentSchema, { ...base, kind: 'forgiven' })).toBe('Kategori wajib dipilih');
  expect(message(paymentSchema, { ...base, kind: 'gift' })).toBe('Jenis pembayaran tidak dikenal');
  const payment = { ...base, kind: 'payment', accountId: uuid(2) };
  expect(paymentSchema.parse(payment)).toEqual(payment);
});

describe('split bill', () => {
  const me = (amount: string) => ({ contactId: null, amount });
  const friend = (n: number, amount: string) => ({ contactId: uuid(n), amount });
  const split = {
    title: 'Makan malam',
    total: '300000',
    txDate: '2026-12-20',
    categoryId: uuid(90),
    payer: { accountId: uuid(80) },
    shares: [me('100000'), friend(1, '100000'), friend(2, '100000')],
    clientRequestId: uuid(70),
  };
  const byFriend = { contactId: uuid(1) };

  it('menerima saya atau teman sebagai pembayar', () => {
    expect(createSplitSchema.parse(split)).toEqual(split);
    expect(createSplitSchema.safeParse({ ...split, payer: byFriend }).success).toBe(true);
  });

  it('bagian pembayar boleh 0, dan kategori tidak perlu bila bagian saya 0', () => {
    const treat = { ...split, categoryId: null, shares: [me('0'), friend(1, '300000')] };
    expect(createSplitSchema.safeParse(treat).success).toBe(true);
    const paidOnly = { ...split, payer: byFriend, shares: [me('300000'), friend(1, '0')] };
    expect(createSplitSchema.safeParse(paidOnly).success).toBe(true);
  });

  const many = (count: number) => Array.from({ length: count }, (_, i) => friend(i + 1, '1'));
  it.each([
    [{ title: '' }, 'Keperluan wajib diisi'],
    [{ shares: [me('100000'), friend(1, '195000')] }, 'Jumlah bagian kurang Rp5.000 dari total'],
    [{ shares: [me('100000'), friend(1, '200000.5')] }, 'Jumlah bagian lebih Rp0,50 dari total'],
    [{ shares: [me('100000'), friend(1, '100000'), friend(1, '100000')] }, 'Setiap teman hanya bisa dipilih sekali'],
    [{ shares: [me('100000'), me('200000')] }, 'Bagianmu harus ada tepat satu'],
    [{ shares: [friend(1, '100000'), friend(2, '200000')] }, 'Bagianmu harus ada tepat satu'],
    [{ shares: [me('300000')] }, 'Pilih minimal satu teman'],
    [{ total: '21', shares: [me('1'), ...many(20)] }, 'Maksimal 20 orang, termasuk kamu'],
    [{ shares: [me('300000'), friend(1, '0')] }, 'Bagian setiap teman harus lebih dari 0'],
    [{ payer: byFriend, shares: [me('0'), friend(1, '300000')] }, 'Bagianmu harus lebih dari 0'],
    [{ payer: byFriend, shares: [me('100000'), friend(1, '200000'), friend(2, '0')] }, 'Bagian setiap teman harus lebih dari 0'],
    [{ payer: { contactId: uuid(9) } }, 'Pembayar harus ikut dalam pembagian'],
    [{ payer: {} }, 'Pilih siapa yang membayar'],
    [{ payer: { accountId: uuid(80), contactId: uuid(1) } }, 'Pilih siapa yang membayar'],
    [{ categoryId: null }, 'Kategori wajib dipilih'],
  ])('menolak %j', (change, expected) => {
    expect(message(createSplitSchema, { ...split, ...change })).toBe(expected);
  });
});

it('riwayat bisa disaring menurut utang', () => {
  expect(listTransactionsSchema.parse({ type: 'debt' }).type).toBe('debt');
});
