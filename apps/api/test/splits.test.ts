import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { resetDb } from './db';
import { type DebtUser, expectMoneyMatches, newDebtUser } from './debt-helpers';

let app: FastifyInstance;
let budi: DebtUser;
let bca: string;
let food: string;
let sari: string;
let andi: string;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newDebtUser(app);
  bca = await budi.account('BCA', '1000000');
  food = await budi.category('Makan & minum');
  [sari, andi] = [await budi.contact('Sari'), await budi.contact('Andi')];
});
afterEach(() => expectMoneyMatches(budi.userId));
afterAll(() => app.close());

const me = (amount: string) => ({ contactId: null, amount });
const friend = (contactId: string, amount: string) => ({ contactId, amount });

/** Rp300.000 untuk tiga orang, dibayar dari BCA. */
const split = (change: object = {}) => ({
  title: 'Makan malam',
  total: '300000',
  txDate: '2026-12-01',
  categoryId: food,
  payer: { accountId: bca },
  shares: [me('100000'), friend(sari, '100000'), friend(andi, '100000')],
  ...change,
});
const paidBySari = (change: object = {}) => split({ payer: { contactId: sari }, ...change });
const create = (body: object = split(), clientRequestId: string = crypto.randomUUID()) =>
  budi.call('POST', '/splits', { ...body, clientRequestId });
const update = (id: string, body: object) => budi.call('PUT', `/splits/${id}`, body);
const pay = (debtId: string, amount: string) =>
  budi.call('POST', `/debts/${debtId}/payments`, {
    kind: 'payment', amount, accountId: bca, txDate: '2026-12-05', clientRequestId: crypto.randomUUID(),
  });
const openDebts = async () =>
  (await budi.call('GET', '/debts')).data.map((debt: Record<string, unknown>) => [debt.contactName, debt.direction, debt.remaining]).sort();
const history = async () => (await budi.call('GET', '/transactions')).data.items;
const debtOf = (data: { shares: { contactId: string | null; debtId: string }[] }, contactId: string | null) =>
  data.shares.find((share) => share.contactId === contactId)!.debtId;

describe('contoh PRD 5.2', () => {
  it('saya yang bayar', async () => {
    const res = await create();
    expect(res.status).toBe(201);
    expect(res.data).toEqual({
      splitBillId: expect.any(String),
      title: 'Makan malam',
      total: '300000.00',
      txDate: '2026-12-01',
      categoryId: food,
      payer: { accountId: bca },
      shares: [
        { contactId: null, name: null, amount: '100000.00', debtId: null, remaining: null },
        { contactId: andi, name: 'Andi', amount: '100000.00', debtId: expect.any(String), remaining: '100000.00' },
        { contactId: sari, name: 'Sari', amount: '100000.00', debtId: expect.any(String), remaining: '100000.00' },
      ],
      hasPayments: false,
    });
    expect(await budi.balance(bca)).toBe('700000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '100000.00' });
    expect(await openDebts()).toEqual([['Andi', 'receivable', '100000.00'], ['Sari', 'receivable', '100000.00']]);

    for (const contactId of [sari, andi]) expect((await pay(debtOf(res.data, contactId), '100000')).status).toBe(201);
    expect(await budi.balance(bca)).toBe('900000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '100000.00' });
    expect(await openDebts()).toEqual([]);
    const { data } = await budi.call('GET', `/splits/${res.data.splitBillId}`);
    expect(data).toMatchObject({ hasPayments: true, shares: [{}, { remaining: '0.00' }, { remaining: '0.00' }] });
  });

  it('teman yang bayar', async () => {
    const { data } = await create(paidBySari());
    expect(data).toMatchObject({ payer: { contactId: sari }, categoryId: food });
    expect(data.shares[0]).toMatchObject({ contactId: null, remaining: '100000.00', debtId: expect.any(String) });
    expect(data.shares[1]).toMatchObject({ contactId: andi, debtId: null, remaining: null });
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '100000.00' });
    expect(await openDebts()).toEqual([['Sari', 'payable', '100000.00']]);

    await pay(debtOf(data, null), '100000');
    expect(await budi.balance(bca)).toBe('900000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '100000.00' });
  });
});

describe('mencatat', () => {
  it('saya membayar tanpa ikut makan: seluruhnya piutang', async () => {
    const { data } = await create(split({ categoryId: null, shares: [me('0'), friend(sari, '300000')] }));
    expect(data).toMatchObject({ categoryId: null, payer: { accountId: bca } });
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '0.00' });
    expect(await history()).toHaveLength(1);
  });

  it('riwayat menampilkan keperluan, asal, dan pembayarnya', async () => {
    const { splitBillId } = (await create(paidBySari())).data;
    const [expense] = await history();
    expect(expense).toMatchObject({
      type: 'expense', accountId: null, note: 'Makan malam', contactName: 'Sari', source: { type: 'split', id: splitBillId },
    });
    expect((await budi.call('DELETE', `/transactions/${expense.transactionId}`)).code).toBe('TRANSACTION_LINKED');
  });

  it('kiriman ulang menghasilkan satu split bill', async () => {
    const key = crypto.randomUUID();
    const results = await Promise.all(Array.from({ length: 6 }, () => create(split(), key)));
    expect(results.map((res) => res.status).sort()).toEqual([200, 200, 200, 200, 200, 201]);
    expect(await budi.balance(bca)).toBe('700000.00');
  });

  it('kegagalan tidak menyisakan apa pun', async () => {
    const gift = await budi.category('Hadiah');
    const missing = crypto.randomUUID();
    const cases: [object, string][] = [
      [split({ payer: { accountId: missing } }), 'ACCOUNT_NOT_FOUND'],
      [split({ categoryId: gift }), 'CATEGORY_TYPE_MISMATCH'],
      [split({ categoryId: missing }), 'CATEGORY_NOT_FOUND'],
      [split({ shares: [me('100000'), friend(missing, '200000')] }), 'CONTACT_NOT_FOUND'],
      [split({ txDate: '2099-01-01' }), 'DATE_IN_FUTURE'],
      [split({ total: '300001' }), 'VALIDATION_ERROR'],
    ];
    for (const [body, code] of cases) expect((await create(body)).code).toBe(code);
    expect([await openDebts(), await history()]).toEqual([[], []]);
    expect((await budi.call('DELETE', `/contacts/${sari}`)).status).toBe(200);
  });

  it('peserta tanpa utang tetap membuat temannya tidak bisa dihapus', async () => {
    await create(paidBySari());
    expect((await budi.call('GET', `/contacts/${andi}`)).data).toMatchObject({ isUsed: true, debts: [] });
    expect((await budi.call('DELETE', `/contacts/${andi}`)).code).toBe('CONTACT_IN_USE');
  });
});

describe('mengubah dan menghapus', () => {
  it('total, judul, dan peserta', async () => {
    const { data } = await create();
    const rina = await budi.contact('Rina');
    const changed = await update(data.splitBillId, split({
      title: 'Makan siang', total: '90000', txDate: '2026-12-02', shares: [me('50000'), friend(sari, '30000'), friend(rina, '10000')],
    }));
    expect(changed).toMatchObject({ status: 200, data: { splitBillId: data.splitBillId, title: 'Makan siang', total: '90000.00' } });
    expect(debtOf(changed.data, sari)).toBe(debtOf(data, sari));
    expect(await budi.balance(bca)).toBe('910000.00');
    expect(await openDebts()).toEqual([['Rina', 'receivable', '10000.00'], ['Sari', 'receivable', '30000.00']]);
    expect((await budi.call('GET', `/debts/${debtOf(changed.data, sari)}`)).data).toMatchObject({ note: 'Makan siang', txDate: '2026-12-02' });
    expect((await budi.call('GET', `/contacts/${andi}`)).data.isUsed).toBe(false);
  });

  it('pembayar berganti dari saya ke teman dan sebaliknya', async () => {
    const { splitBillId } = (await create()).data;
    expect((await update(splitBillId, paidBySari())).data.payer).toEqual({ contactId: sari });
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect(await openDebts()).toEqual([['Sari', 'payable', '100000.00']]);
    expect((await update(splitBillId, split())).data.payer).toEqual({ accountId: bca });
    expect(await budi.balance(bca)).toBe('700000.00');
    expect(await openDebts()).toEqual([['Andi', 'receivable', '100000.00'], ['Sari', 'receivable', '100000.00']]);
  });

  it('jatuh tempo bertahan, kecuali menjadi sebelum tanggalnya', async () => {
    const { data } = await create();
    const debtId = debtOf(data, sari);
    const debt = { contactId: sari, amount: '100000', txDate: '2026-12-01', accountId: null, note: 'Makan malam', dueDate: '2026-12-10' };
    expect((await budi.call('PUT', `/debts/${debtId}`, debt)).data.dueDate).toBe('2026-12-10');
    await update(data.splitBillId, split({ txDate: '2026-12-09' }));
    expect((await budi.call('GET', `/debts/${debtId}`)).data.dueDate).toBe('2026-12-10');
    await update(data.splitBillId, split({ txDate: '2026-12-11' }));
    expect((await budi.call('GET', `/debts/${debtId}`)).data.dueDate).toBeNull();
  });

  it('utangnya tidak bisa diubah atau dihapus langsung', async () => {
    const debtId = debtOf((await create()).data, sari);
    const debt = { contactId: sari, amount: '100000', txDate: '2026-12-01', accountId: null, note: 'Makan malam' };
    for (const change of [{ amount: '1' }, { note: 'lain' }, { accountId: bca }]) {
      expect((await budi.call('PUT', `/debts/${debtId}`, { ...debt, ...change })).code).toBe('DEBT_FROM_SPLIT');
    }
    expect((await budi.call('DELETE', `/debts/${debtId}`)).code).toBe('DEBT_FROM_SPLIT');
  });

  it('ditolak setelah ada cicilan, dan bisa lagi setelah cicilannya dihapus', async () => {
    const { data } = await create();
    const debtId = debtOf(data, sari);
    const { paymentId } = (await pay(debtId, '5000')).data.payments[0];
    expect(await update(data.splitBillId, split())).toMatchObject({ status: 409, code: 'SPLIT_HAS_PAYMENTS' });
    expect(await budi.call('DELETE', `/splits/${data.splitBillId}`)).toMatchObject({ status: 409, code: 'SPLIT_HAS_PAYMENTS' });

    await budi.call('DELETE', `/debts/${debtId}/payments/${paymentId}`);
    expect((await update(data.splitBillId, split())).status).toBe(200);
    expect((await budi.call('DELETE', `/splits/${data.splitBillId}`)).status).toBe(200);
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect([await openDebts(), await history()]).toEqual([[], []]);
    expect((await budi.call('GET', `/splits/${data.splitBillId}`)).code).toBe('SPLIT_NOT_FOUND');
  });

  it('cicilan dan perubahan yang bersamaan tidak merusak saldo', async () => {
    const { data } = await create();
    const [paid, changed] = await Promise.all([
      pay(debtOf(data, sari), '100000'),
      update(data.splitBillId, split({ total: '200000', shares: [me('100000'), friend(sari, '50000'), friend(andi, '50000')] })),
    ]);
    // Yang selesai lebih dulu menang; yang lain ditolak dengan penjelasan.
    expect([paid.status, changed.status].sort()).toEqual(paid.status === 201 ? [201, 409] : [200, 400]);
  });
});

it('tanpa login 401; milik orang lain dan ID yang salah 404', async () => {
  const { splitBillId } = (await create()).data;
  expect((await app.inject({ url: `/api/v1/splits/${splitBillId}` })).statusCode).toBe(401);
  const other = await newDebtUser(app, 'lain@x.com');
  const theirs = {
    ...split(),
    payer: { accountId: await other.account() },
    categoryId: await other.category('Makan & minum'),
    shares: [me('1'), friend(await other.contact('Rina'), '299999')],
  };
  for (const id of [splitBillId, 'abc']) {
    for (const res of [
      await other.call('GET', `/splits/${id}`),
      await other.call('PUT', `/splits/${id}`, theirs),
      await other.call('DELETE', `/splits/${id}`),
    ]) expect(res).toMatchObject({ status: 404, code: 'SPLIT_NOT_FOUND' });
  }
});
