import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { transactionsTable } from '../src/core/database/schema';
import { resetDb } from './db';
import { type TestUser, expectBalancesMatch, newUser } from './finance-helpers';

let app: FastifyInstance;
let budi: TestUser;
let bca: string;
let gopay: string;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newUser(app);
  bca = await budi.account('BCA', '500000');
  gopay = await budi.account('GoPay', '10000');
});
afterEach(() => expectBalancesMatch(budi.userId));
afterAll(() => app.close());

const transfer = (changes: object = {}) => ({
  type: 'transfer',
  accountId: bca,
  toAccountId: gopay,
  amount: '100000',
  feeAmount: '2500',
  txDate: '2026-12-01',
  note: 'isi saldo',
  ...changes,
});
const create = (body: object = transfer(), clientRequestId: string = crypto.randomUUID()) =>
  budi.call('POST', '/transactions', { ...body, clientRequestId });
const update = (id: string, changes: object = {}) => budi.call('PUT', `/transactions/${id}`, transfer(changes));
const balances = async () => [await budi.balance(bca), await budi.balance(gopay)];
const count = () => db.$count(transactionsTable);

/** ID kedua baris transfer: sisi keluar dan sisi masuk. */
async function sides() {
  const idOf = async (type: 'transfer_out' | 'transfer_in') => {
    const [row] = await db.select().from(transactionsTable).where(eq(transactionsTable.type, type));
    return row.transactionId;
  };
  return { out: await idOf('transfer_out'), in: await idOf('transfer_in') };
}

it('memindahkan uang; biaya admin hanya mengurangi akun asal', async () => {
  const { status, data } = await create();
  expect(status).toBe(201);
  expect(data).toEqual({
    source: null,
    contactName: null,
    transactionId: expect.any(String),
    type: 'transfer_out',
    accountId: bca,
    counterpartAccountId: gopay,
    categoryId: null,
    amount: '100000.00',
    feeAmount: '2500.00',
    note: 'isi saldo',
    txDate: '2026-12-01',
  });
  expect(await balances()).toEqual(['397500.00', '110000.00']);
});

it('kedua sisi menampilkan akun lawan dan biaya yang sama', async () => {
  await create();
  const { data } = await budi.call('GET', `/transactions/${(await sides()).in}`);
  expect(data).toMatchObject({
    type: 'transfer_in',
    accountId: gopay,
    counterpartAccountId: bca,
    amount: '100000.00',
    feeAmount: '2500.00',
    note: 'isi saldo',
  });
});

it('kiriman ulang bersamaan hanya memindahkan uang sekali', async () => {
  const requestId = crypto.randomUUID();
  const results = await Promise.all(Array.from({ length: 5 }, () => create(transfer(), requestId)));
  expect(results.map((res) => res.status).sort()).toEqual([200, 200, 200, 200, 201]);
  expect(new Set(results.map((res) => res.data.transactionId)).size).toBe(1);
  expect(await count()).toBe(2);
  expect(await balances()).toEqual(['397500.00', '110000.00']);
});

describe.each(['out', 'in'] as const)('lewat sisi %s', (side) => {
  it('mengubah memengaruhi kedua akun', async () => {
    await create();
    const id = (await sides())[side];
    const { status, data } = await update(id, { amount: '50000', feeAmount: '0', note: 'koreksi', txDate: '2026-12-02' });
    expect(status).toBe(200);
    expect(data).toMatchObject({ transactionId: id, amount: '50000.00', feeAmount: '0.00' });
    expect(await balances()).toEqual(['450000.00', '60000.00']);
    const rows = await db.select().from(transactionsTable);
    expect(rows.map((row) => [row.amount, row.note, row.txDate])).toEqual([
      ['50000.00', 'koreksi', '2026-12-02'],
      ['50000.00', 'koreksi', '2026-12-02'],
    ]);
  });

  it('menghapus mengembalikan kedua saldo', async () => {
    await create();
    expect((await budi.call('DELETE', `/transactions/${(await sides())[side]}`)).status).toBe(200);
    expect(await count()).toBe(0);
    expect(await balances()).toEqual(['500000.00', '10000.00']);
  });
});

it('membalik arah transfer', async () => {
  await create();
  await update((await sides()).out, { accountId: gopay, toAccountId: bca });
  expect(await balances()).toEqual(['600000.00', '-92500.00']);
});

it('mengganti akun tujuan', async () => {
  const kas = await budi.account('Kas', '0');
  await create();
  await update((await sides()).in, { toAccountId: kas });
  expect(await balances()).toEqual(['397500.00', '10000.00']);
  expect(await budi.balance(kas)).toBe('100000.00');
});

it('transfer berlawanan arah secara bersamaan tidak saling mengunci', async () => {
  const back = transfer({ accountId: gopay, toAccountId: bca, amount: '1000', feeAmount: '0' });
  const results = await Promise.all(
    Array.from({ length: 40 }, (_, i) => create(i % 2 ? back : transfer({ amount: '1000', feeAmount: '0' }))),
  );
  expect(results.every((res) => res.status === 201)).toBe(true);
  expect(await balances()).toEqual(['500000.00', '10000.00']);
});

it('ubah dan hapus dari kedua sisi secara bersamaan tidak merusak saldo', async () => {
  await create();
  const ids = await sides();
  const results = await Promise.all([
    update(ids.in, { amount: '1000' }),
    budi.call('DELETE', `/transactions/${ids.out}`),
    update(ids.out, { amount: '2000' }),
    budi.call('DELETE', `/transactions/${ids.in}`),
  ]);
  expect(results.every((res) => [200, 404].includes(res.status))).toBe(true);
  expect(await count()).toBe(0);
  expect(await balances()).toEqual(['500000.00', '10000.00']);
});

it('transfer tidak bisa diubah menjadi pengeluaran, dan sebaliknya', async () => {
  const { data: categories } = await budi.call('GET', '/categories');
  const { categoryId } = categories.find((item: { type: string }) => item.type === 'expense');
  const expense = { type: 'expense', accountId: bca, categoryId, amount: '1', txDate: '2026-12-01' };
  await create();
  const locked = { status: 400, code: 'TYPE_LOCKED' };
  expect(await budi.call('PUT', `/transactions/${(await sides()).in}`, expense)).toMatchObject(locked);
  const { data } = await create(expense);
  expect(await update(data.transactionId)).toMatchObject(locked);
});

it('akun arsip ditolak sebagai tujuan baru, tetapi transfer lamanya bisa diperbaiki', async () => {
  await create();
  await budi.call('PATCH', `/accounts/${gopay}`, { isArchived: true });
  expect(await create()).toMatchObject({ status: 409, code: 'ACCOUNT_ARCHIVED' });
  expect((await update((await sides()).in, { feeAmount: '0' })).status).toBe(200);
  expect(await balances()).toEqual(['400000.00', '110000.00']);
});

it('akun orang lain tidak bisa menjadi asal atau tujuan', async () => {
  const ani = await newUser(app, 'ani@x.com');
  const theirs = await ani.account('Ani', '1000');
  const missing = { status: 404, code: 'ACCOUNT_NOT_FOUND' };
  expect(await create(transfer({ toAccountId: theirs }))).toMatchObject(missing);
  expect(await create(transfer({ accountId: theirs }))).toMatchObject(missing);
  await create();
  expect(await update((await sides()).out, { toAccountId: theirs })).toMatchObject(missing);
  expect(await ani.balance(theirs)).toBe('1000.00');
  expect(await balances()).toEqual(['397500.00', '110000.00']);
});
