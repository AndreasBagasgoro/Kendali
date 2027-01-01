import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { resetDb } from './db';
import { type DebtUser, expectMoneyMatches, newDebtUser } from './debt-helpers';

let app: FastifyInstance;
let budi: DebtUser;
let bca: string;
let gopay: string;
let makan: string;
let transport: string;
let gaji: string;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newDebtUser(app);
  bca = await budi.account('BCA', '1000000');
  gopay = await budi.account('GoPay', '0');
  [makan, transport, gaji] = [
    await budi.category('Makan & minum'),
    await budi.category('Transportasi'),
    await budi.category('Gaji'),
  ];
});
afterAll(() => app.close());

const record = async (body: object): Promise<string> => {
  const res = await budi.call('POST', '/transactions', {
    accountId: bca, amount: '10000', txDate: '2026-12-10', clientRequestId: crypto.randomUUID(), ...body,
  });
  expect(res.status).toBe(201);
  return res.data.transactionId;
};
const expense = (categoryId = makan) => record({ type: 'expense', categoryId });
const income = () => record({ type: 'income', categoryId: gaji });
const transfer = () => record({ type: 'transfer', toAccountId: gopay, feeAmount: '2500' });
const lend = async () => {
  const debt = await budi.createDebt({ contactId: await budi.contact('Ani'), accountId: bca });
  expect(debt.status).toBe(201);
  return (await budi.call('GET', '/transactions?type=debt')).data.items[0].transactionId as string;
};

const move = (transactionIds: string[], categoryId = transport, user = budi) =>
  user.call('POST', '/transactions/bulk', { action: 'category', transactionIds, categoryId });
const remove = (transactionIds: string[], user = budi) =>
  user.call('POST', '/transactions/bulk', { action: 'delete', transactionIds });
const items = async (query = '') => (await budi.call('GET', `/transactions${query}`)).data.items;
const balances = async () => [await budi.balance(bca), await budi.balance(gopay)];

describe('ganti kategori', () => {
  it('memindahkan semua yang dipilih tanpa mengubah saldo', async () => {
    const ids = [await expense(), await expense()];
    const other = await expense();
    const before = await balances();
    // ID yang ditulis dua kali, juga dengan huruf besar, tetap satu transaksi.
    expect(await move([...ids, ids[0].toUpperCase()])).toMatchObject({ status: 200, data: { changed: 2 } });
    const moved = await items(`?categoryId=${transport}`);
    expect(moved.map((item: { transactionId: string }) => item.transactionId).sort()).toEqual([...ids].sort());
    expect((await items(`?categoryId=${makan}`))[0].transactionId).toBe(other);
    expect(await balances()).toEqual(before);
    await expectMoneyMatches(budi.userId);
  });

  it.each([
    ['pemasukan', income],
    ['transfer', transfer],
  ])('%s di antara pengeluaran membatalkan semuanya', async (_name, create) => {
    const ids = [await expense(), await create()];
    expect(await move(ids)).toMatchObject({ status: 400, code: 'BULK_TYPE_MISMATCH' });
    expect(await items(`?categoryId=${transport}`)).toEqual([]);
  });

  it('kategori yang tidak ada atau milik orang lain 404', async () => {
    const ani = await newDebtUser(app, 'ani@x.com');
    for (const categoryId of [crypto.randomUUID(), await ani.category('Transportasi')]) {
      expect(await move([await expense()], categoryId)).toMatchObject({ status: 404, code: 'CATEGORY_NOT_FOUND' });
    }
  });
});

describe('hapus', () => {
  it('campuran jenis mengembalikan saldo, juga pada akun arsip', async () => {
    const ids = [await expense(), await income(), await transfer()];
    await budi.call('POST', `/accounts/${bca}/adjust`, { actualBalance: '5' });
    const adjustment = (await items('?type=adjustment'))[0].transactionId;
    await budi.call('PATCH', `/accounts/${gopay}`, { isArchived: true });
    expect(await remove([...ids, adjustment])).toMatchObject({ status: 200, data: { changed: 4 } });
    expect(await items()).toEqual([]);
    expect(await balances()).toEqual(['1000000.00', '0.00']);
    await expectMoneyMatches(budi.userId);
  });

  it('kedua sisi transfer yang sama dihitung sekali', async () => {
    const out = await transfer();
    const [incoming] = await items(`?accountId=${gopay}`);
    expect((await remove([incoming.transactionId, out])).data).toEqual({ changed: 1 });
    expect(await balances()).toEqual(['1000000.00', '0.00']);
  });

  it('dua permintaan bersamaan: satu berhasil, saldo tetap benar', async () => {
    const ids = [await expense(), await income(), await transfer()];
    const results = await Promise.all([remove(ids), remove([...ids].reverse())]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 404]);
    expect(await balances()).toEqual(['1000000.00', '0.00']);
    await expectMoneyMatches(budi.userId);
  });
});

describe('satu yang bermasalah membatalkan semuanya', () => {
  const actions = [
    ['ganti kategori', (ids: string[]) => move(ids)],
    ['hapus', (ids: string[]) => remove(ids)],
  ] as const;

  it.each(actions)('%s: transaksi yang sudah hilang', async (_name, run) => {
    const id = await expense();
    expect(await run([id, crypto.randomUUID()])).toMatchObject({ status: 404, code: 'BULK_CHANGED' });
    expect(await items(`?categoryId=${makan}`)).toHaveLength(1);
  });

  it.each(actions)('%s: transaksi dari utang', async (_name, run) => {
    const id = await expense();
    expect(await run([id, await lend()])).toMatchObject({ status: 409, code: 'TRANSACTION_LINKED' });
    expect(await items(`?categoryId=${makan}`)).toHaveLength(1);
    await expectMoneyMatches(budi.userId);
  });

  it.each(actions)('%s: bagian saya dari split bill', async (_name, run) => {
    const ani = await budi.contact('Ani');
    const split = await budi.call('POST', '/splits', {
      title: 'Makan', total: '20000', txDate: '2026-12-10', categoryId: makan, payer: { contactId: ani },
      shares: [{ contactId: null, amount: '10000' }, { contactId: ani, amount: '10000' }],
      clientRequestId: crypto.randomUUID(),
    });
    expect(split.status).toBe(201);
    const [mine] = await items();
    expect(await run([mine.transactionId])).toMatchObject({ status: 409, code: 'TRANSACTION_LINKED' });
  });

  it('transaksi orang lain tidak tersentuh', async () => {
    const id = await expense();
    const ani = await newDebtUser(app, 'ani@x.com');
    expect(await remove([id], ani)).toMatchObject({ status: 404, code: 'BULK_CHANGED' });
    expect(await move([id], await ani.category('Transportasi'), ani)).toMatchObject({ status: 404, code: 'BULK_CHANGED' });
    expect(await items()).toHaveLength(1);
  });
});

describe('isi permintaan', () => {
  const ids = (count: number) => Array.from({ length: count }, () => crypto.randomUUID());

  it.each([
    ['tanpa transaksi', { action: 'delete', transactionIds: [] }, 'Pilih minimal satu transaksi'],
    ['101 transaksi', { action: 'delete', transactionIds: ids(101) }, 'Maksimal 100 transaksi sekali ubah'],
    ['ID rusak', { action: 'delete', transactionIds: ['abc'] }, 'Transaksi tidak valid'],
    ['tanpa kategori', { action: 'category', transactionIds: ids(1) }, 'Kategori wajib dipilih'],
    ['tindakan lain', { action: 'arsip', transactionIds: ids(1) }, 'Tindakan tidak dikenal'],
  ])('menolak %s', async (_name, body, message) => {
    expect(await budi.call('POST', '/transactions/bulk', body)).toMatchObject({
      status: 400, code: 'VALIDATION_ERROR', message,
    });
  });

  it('100 transaksi diterima', async () => {
    expect(await remove(ids(100))).toMatchObject({ status: 404, code: 'BULK_CHANGED' });
  });

  it('perlu login', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/v1/transactions/bulk', payload: {} })).statusCode).toBe(401);
  });
});
