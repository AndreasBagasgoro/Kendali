import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { resetDb } from './db';
import { type DebtUser, expectMoneyMatches, newDebtUser } from './debt-helpers';

let app: FastifyInstance;
let budi: DebtUser;
let bca: string;
let sari: string;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newDebtUser(app);
  bca = await budi.account('BCA', '1000000');
  sari = await budi.contact('Sari');
});
afterEach(() => expectMoneyMatches(budi.userId));
afterAll(() => app.close());

/** Utang Rp200.000 dari BCA. */
const debt = async (change: object = {}): Promise<string> =>
  (await budi.createDebt({ contactId: sari, accountId: bca, ...change })).data.debtId;
const add = (debtId: string, body: object, clientRequestId: string = crypto.randomUUID()) =>
  budi.call('POST', `/debts/${debtId}/payments`, { txDate: '2026-12-05', clientRequestId, ...body });
const pay = (debtId: string, amount: string, clientRequestId?: string, change: object = {}) =>
  add(debtId, { kind: 'payment', amount, accountId: bca, ...change }, clientRequestId);
const forgive = (debtId: string, amount: string, categoryId: string) =>
  add(debtId, { kind: 'forgiven', amount, categoryId });
const read = async (debtId: string) => (await budi.call('GET', `/debts/${debtId}`)).data;

describe('pelunasan', () => {
  it('piutang dicicil sampai lunas tanpa menjadi pemasukan', async () => {
    const id = await debt();
    const first = await pay(id, '50000');
    expect(first.status).toBe(201);
    expect(first.data).toMatchObject({ remaining: '150000.00', hasPayments: true, accountId: bca });
    expect(first.data.payments).toEqual([
      { paymentId: expect.any(String), kind: 'payment', amount: '50000.00', txDate: '2026-12-05', accountId: bca, categoryId: null },
    ]);
    expect((await pay(id, '150000', undefined, { txDate: '2026-12-06' })).data.remaining).toBe('0.00');

    const done = await read(id);
    expect(done.payments.map((item: { amount: string }) => item.amount)).toEqual(['150000.00', '50000.00']);
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '0.00' });
    expect((await budi.call('GET', '/debts')).data).toEqual([]);
    expect((await budi.call('GET', `/contacts/${sari}`)).data).toMatchObject({ receivable: '0.00', isUsed: true });
  });

  it('utang saya dibayar tanpa menjadi pengeluaran', async () => {
    const id = await debt({ direction: 'payable' });
    await pay(id, '50000');
    expect(await budi.balance(bca)).toBe('1150000.00');
    await pay(id, '150000');
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '0.00' });
  });

  it('pelunasan muncul di riwayat dengan asal utangnya', async () => {
    const id = await debt({ note: 'bensin' });
    await pay(id, '50000');
    const { items } = (await budi.call('GET', '/transactions?type=debt')).data;
    expect(items.map((item: { type: string }) => item.type)).toEqual(['debt_in', 'debt_out']);
    expect(items[0]).toMatchObject({ note: 'bensin', contactName: 'Sari', source: { type: 'debt', id } });
  });

  it('melebihi sisa ditolak dengan menyebut sisanya', async () => {
    const id = await debt();
    await pay(id, '105000');
    expect(await pay(id, '95000.01')).toMatchObject({ status: 400, code: 'PAYMENT_TOO_LARGE', message: expect.stringContaining('Rp95.000') });
    expect((await pay(id, '95000')).status).toBe(201);
    expect(await pay(id, '1')).toMatchObject({ code: 'PAYMENT_TOO_LARGE', message: expect.stringContaining('lunas') });
  });

  it('dua pelunasan penuh bersamaan: satu berhasil', async () => {
    const id = await debt();
    const results = await Promise.all([pay(id, '200000'), pay(id, '200000')]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 400]);
  });

  it('20 cicilan bersamaan tidak ada yang hilang', async () => {
    const id = await debt();
    const results = await Promise.all(Array.from({ length: 20 }, () => pay(id, '10000')));
    expect(results.every((res) => res.status === 201)).toBe(true);
    expect((await read(id)).remaining).toBe('0.00');
    expect(await budi.balance(bca)).toBe('1000000.00');
  });

  it('kiriman ulang mencatat satu pembayaran, juga bila utangnya sudah lunas', async () => {
    const id = await debt();
    const [key, other] = [crypto.randomUUID(), crypto.randomUUID()];
    expect((await pay(id, '50000', key)).status).toBe(201);
    expect((await pay(id, '50000', key)).status).toBe(200);

    const results = await Promise.all(Array.from({ length: 6 }, () => pay(id, '150000', other)));
    expect(results.map((res) => res.status).sort()).toEqual([200, 200, 200, 200, 200, 201]);
    expect((await read(id)).payments).toHaveLength(2);
  });

  it('menolak tanggal sebelum utang, tanggal depan, dan akun arsip', async () => {
    const id = await debt();
    expect((await pay(id, '1', undefined, { txDate: '2026-11-30' })).code).toBe('DATE_BEFORE_DEBT');
    expect((await pay(id, '1', undefined, { txDate: '2099-01-01' })).code).toBe('DATE_IN_FUTURE');
    await budi.call('PATCH', `/accounts/${bca}`, { isArchived: true });
    expect((await pay(id, '1')).code).toBe('ACCOUNT_ARCHIVED');
    expect((await read(id)).payments).toEqual([]);
  });
});

describe('pengikhlasan', () => {
  it('sisa piutang menjadi pengeluaran tanpa mengubah saldo', async () => {
    const id = await debt();
    await pay(id, '50000');
    const other = await budi.category('Makan & minum');
    const { data } = await forgive(id, '150000', other);
    expect(data).toMatchObject({ remaining: '0.00' });
    expect(data.payments[0]).toMatchObject({ kind: 'forgiven', accountId: null, categoryId: other });
    expect(await budi.balance(bca)).toBe('850000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '150000.00' });
  });

  it('utang yang diikhlaskan teman menjadi pemasukan', async () => {
    const id = await debt({ direction: 'payable' });
    await forgive(id, '200000', await budi.category('Hadiah'));
    expect(await budi.balance(bca)).toBe('1200000.00');
    expect(await budi.summary()).toEqual({ income: '200000.00', expense: '0.00' });
  });

  it('kategorinya harus sejenis', async () => {
    const [food, gift] = [await budi.category('Makan & minum'), await budi.category('Hadiah')];
    expect((await forgive(await debt(), '1', gift)).code).toBe('CATEGORY_TYPE_MISMATCH');
    expect((await forgive(await debt({ direction: 'payable' }), '1', food)).code).toBe('CATEGORY_TYPE_MISMATCH');
  });

  it('kategorinya ikut pindah saat kategori dihapus', async () => {
    const [food, fun] = [await budi.category('Makan & minum'), await budi.category('Hiburan')];
    const id = await debt();
    await forgive(id, '200000', food);
    expect((await budi.call('DELETE', `/categories/${food}?moveTo=${fun}`)).status).toBe(200);
    expect((await read(id)).payments[0].categoryId).toBe(fun);
  });
});

describe('setelah ada pembayaran', () => {
  const body = (change: object = {}) => ({ contactId: sari, amount: '200000', txDate: '2026-12-01', accountId: bca, ...change });

  it('hanya keperluan dan jatuh tempo yang bisa diubah', async () => {
    const id = await debt();
    await pay(id, '1');
    const { data } = await budi.call('PUT', `/debts/${id}`, body({ note: 'baru', dueDate: '2026-12-31' }));
    expect(data).toMatchObject({ note: 'baru', dueDate: '2026-12-31' });
    expect(data.payments).toHaveLength(1);
    const andi = await budi.contact('Andi');
    for (const change of [{ amount: '1' }, { txDate: '2026-12-02' }, { accountId: null }, { contactId: andi }]) {
      expect(await budi.call('PUT', `/debts/${id}`, body(change))).toMatchObject({ status: 409, code: 'DEBT_HAS_PAYMENTS' });
    }
    expect(await budi.call('DELETE', `/debts/${id}`)).toMatchObject({ status: 409, code: 'DEBT_HAS_PAYMENTS' });
  });

  it('menghapus pembayaran membuka kembali utang, juga bila akunnya sudah diarsipkan', async () => {
    const id = await debt();
    const { paymentId } = (await pay(id, '200000')).data.payments[0];
    await budi.call('PATCH', `/accounts/${bca}`, { isArchived: true });
    const res = await budi.call('DELETE', `/debts/${id}/payments/${paymentId}`);
    expect(res).toMatchObject({ status: 200, data: { remaining: '200000.00', hasPayments: false, payments: [] } });
    expect(await budi.balance(bca)).toBe('800000.00');
    expect((await budi.call('DELETE', `/debts/${id}`)).status).toBe(200);
  });

  it('pembayaran utang lain atau orang lain tidak ditemukan', async () => {
    const [id, second] = [await debt(), await debt()];
    const { paymentId } = (await pay(id, '1')).data.payments[0];
    for (const path of [`/debts/${second}/payments/${paymentId}`, `/debts/${id}/payments/abc`]) {
      expect(await budi.call('DELETE', path)).toMatchObject({ status: 404, code: 'PAYMENT_NOT_FOUND' });
    }
    const other = await newDebtUser(app, 'lain@x.com');
    expect((await other.call('DELETE', `/debts/${id}/payments/${paymentId}`)).code).toBe('DEBT_NOT_FOUND');
    const theirs = { kind: 'payment', amount: '1', txDate: '2026-12-05', accountId: await other.account(), clientRequestId: crypto.randomUUID() };
    expect((await other.call('POST', `/debts/${id}/payments`, theirs)).code).toBe('DEBT_NOT_FOUND');
    expect((await budi.call('POST', `/debts/${id}/payments`, theirs)).code).toBe('ACCOUNT_NOT_FOUND');
  });
});
