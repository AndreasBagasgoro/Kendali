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
const missing = crypto.randomUUID();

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

const contacts = async () => (await budi.call('GET', '/contacts')).data;
const history = async (query = '') => (await budi.call('GET', `/transactions${query}`)).data.items;

describe('kontak', () => {
  it('ditambah, diubah namanya, diurutkan, dan dihapus', async () => {
    const andi = await budi.contact(' andi ');
    expect(await contacts()).toEqual([
      { contactId: andi, name: 'andi', receivable: '0.00', payable: '0.00', isUsed: false },
      { contactId: sari, name: 'Sari', receivable: '0.00', payable: '0.00', isUsed: false },
    ]);

    const renamed = await budi.call('PATCH', `/contacts/${andi}`, { name: 'Zaki' });
    expect([renamed.status, renamed.data.name]).toEqual([200, 'Zaki']);
    expect((await budi.call('DELETE', `/contacts/${andi}`)).status).toBe(200);
    expect((await contacts()).map((item: { name: string }) => item.name)).toEqual(['Sari']);
  });

  it('nama ganda ditolak saat menambah dan mengubah', async () => {
    expect(await budi.call('POST', '/contacts', { name: 'SARI' })).toMatchObject({ status: 409, code: 'CONTACT_EXISTS' });
    const andi = await budi.contact('Andi');
    expect(await budi.call('PATCH', `/contacts/${andi}`, { name: 'sari' })).toMatchObject({ status: 409, code: 'CONTACT_EXISTS' });
  });

  it('yang pernah dipakai tidak bisa dihapus', async () => {
    await budi.createDebt({ contactId: sari });
    expect(await budi.call('DELETE', `/contacts/${sari}`)).toMatchObject({ status: 409, code: 'CONTACT_IN_USE' });
    expect((await contacts())[0].isUsed).toBe(true);
  });

  it('menjumlahkan piutang dan utang, dan memuat daftarnya', async () => {
    await budi.createDebt({ contactId: sari, amount: '100000.5' });
    await budi.createDebt({ contactId: sari, amount: '50000' });
    await budi.createDebt({ contactId: sari, amount: '30000', direction: 'payable' });
    const { data } = await budi.call('GET', `/contacts/${sari}`);
    expect(data).toMatchObject({ name: 'Sari', receivable: '150000.50', payable: '30000.00', isUsed: true });
    expect(data.debts).toHaveLength(3);
  });
});

describe('mencatat utang', () => {
  it('meminjamkan mengurangi saldo tanpa menjadi pengeluaran', async () => {
    const res = await budi.createDebt({ contactId: sari, accountId: bca, dueDate: '2026-12-31', note: 'bensin' });
    expect(res.status).toBe(201);
    expect(res.data).toEqual({
      debtId: expect.any(String),
      contactId: sari,
      contactName: 'Sari',
      direction: 'receivable',
      amount: '200000.00',
      remaining: '200000.00',
      txDate: '2026-12-01',
      dueDate: '2026-12-31',
      note: 'bensin',
      accountId: bca,
      splitBillId: null,
      hasPayments: false,
    });
    expect(await budi.balance(bca)).toBe('800000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '0.00' });
    expect((await budi.call('GET', `/debts/${res.data.debtId}`)).data).toEqual({ ...res.data, payments: [] });
  });

  it('meminjam menambah saldo tanpa menjadi pemasukan', async () => {
    await budi.createDebt({ contactId: sari, accountId: bca, direction: 'payable' });
    expect(await budi.balance(bca)).toBe('1200000.00');
    expect(await budi.summary()).toEqual({ income: '0.00', expense: '0.00' });
  });

  it('utang lama tidak mengubah saldo dan tidak masuk riwayat', async () => {
    const { data } = await budi.createDebt({ contactId: sari });
    expect(data.accountId).toBeNull();
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect(await history()).toEqual([]);
  });

  it('kiriman ulang, berurutan maupun bersamaan, menghasilkan satu utang', async () => {
    const send = (key: string) => budi.createDebt({ contactId: sari, accountId: bca, amount: '1000' }, key);
    const [key, other] = [crypto.randomUUID(), crypto.randomUUID()];
    const [first, second] = [await send(key), await send(key)];
    expect([first.status, second.status]).toEqual([201, 200]);
    expect(second.data).toEqual(first.data);

    const results = await Promise.all(Array.from({ length: 8 }, () => send(other)));
    expect(results.map((res) => res.status).sort()).toEqual([200, 200, 200, 200, 200, 200, 200, 201]);
    expect(await budi.balance(bca)).toBe('998000.00');
  });

  it('menolak tanggal depan, akun arsip, dan nominal yang melebihi batas saldo', async () => {
    expect((await budi.createDebt({ contactId: sari, txDate: '2099-01-01' })).code).toBe('DATE_IN_FUTURE');
    const huge = { contactId: sari, accountId: bca, direction: 'payable', amount: '9999999999999' };
    expect((await budi.createDebt(huge)).code).toBe('AMOUNT_TOO_LARGE');
    await budi.call('PATCH', `/accounts/${bca}`, { isArchived: true });
    expect((await budi.createDebt({ contactId: sari, accountId: bca })).code).toBe('ACCOUNT_ARCHIVED');
    expect((await budi.call('GET', '/debts')).data).toEqual([]);
  });

  it('daftar mengurutkan jatuh tempo terdekat, yang tanpa jatuh tempo terakhir', async () => {
    for (const [note, dueDate] of [['a', null], ['b', '2026-12-30'], ['c', '2026-12-10']]) {
      await budi.createDebt({ contactId: sari, note, dueDate });
    }
    const { data } = await budi.call('GET', '/debts');
    expect(data.map((item: { note: string }) => item.note)).toEqual(['c', 'b', 'a']);
  });
});

describe('mengubah dan menghapus utang', () => {
  const body = (change: object = {}) => ({
    contactId: sari,
    amount: '200000',
    txDate: '2026-12-01',
    accountId: bca,
    ...change,
  });

  it('mengubah semua isian memindahkan dampaknya pada saldo', async () => {
    const andi = await budi.contact('Andi');
    const cash = await budi.account('Dompet', '500000');
    const { debtId } = (await budi.createDebt(body())).data;
    const change = body({ contactId: andi, amount: '75000', accountId: cash, txDate: '2026-12-02', dueDate: '2026-12-09', note: 'pulsa' });
    const { status, data } = await budi.call('PUT', `/debts/${debtId}`, change);
    expect(status).toBe(200);
    expect(data).toMatchObject({ ...change, amount: '75000.00', remaining: '75000.00', contactName: 'Andi' });
    expect([await budi.balance(bca), await budi.balance(cash)]).toEqual(['1000000.00', '425000.00']);
    expect(await history()).toHaveLength(1);
  });

  it('bisa berganti antara utang lama dan utang dengan akun', async () => {
    const { debtId } = (await budi.createDebt(body())).data;
    expect((await budi.call('PUT', `/debts/${debtId}`, body({ accountId: null }))).data.accountId).toBeNull();
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect((await budi.call('PUT', `/debts/${debtId}`, body())).data.accountId).toBe(bca);
    expect(await budi.balance(bca)).toBe('800000.00');
  });

  it('akun yang kemudian diarsipkan tetap bisa dipakai utangnya sendiri', async () => {
    const { debtId } = (await budi.createDebt(body())).data;
    await budi.call('PATCH', `/accounts/${bca}`, { isArchived: true });
    expect((await budi.call('PUT', `/debts/${debtId}`, body({ amount: '1000' }))).status).toBe(200);
    expect(await budi.balance(bca)).toBe('999000.00');
  });

  it('menghapus mengembalikan saldo', async () => {
    const { debtId } = (await budi.createDebt(body())).data;
    expect((await budi.call('DELETE', `/debts/${debtId}`)).status).toBe(200);
    expect(await budi.balance(bca)).toBe('1000000.00');
    expect(await history()).toEqual([]);
    expect(await budi.call('GET', `/debts/${debtId}`)).toMatchObject({ status: 404, code: 'DEBT_NOT_FOUND' });
  });
});

describe('riwayat transaksi', () => {
  it('memuat nama teman, keperluan terbaru, dan asalnya; bisa disaring', async () => {
    const { debtId } = (await budi.createDebt({ contactId: sari, accountId: bca, note: 'bensin' })).data;
    const food = await budi.category('Makan & minum');
    await budi.call('POST', '/transactions', {
      type: 'expense', accountId: bca, categoryId: food, amount: '1000', txDate: '2026-12-01', clientRequestId: crypto.randomUUID(),
    });
    await budi.call('PUT', `/debts/${debtId}`, {
      contactId: sari, amount: '200000', txDate: '2026-12-01', accountId: bca, note: 'parkir',
    });

    const items = await history('?type=debt');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      type: 'debt_out', note: 'parkir', contactName: 'Sari', source: { type: 'debt', id: debtId }, amount: '200000.00',
    });
    const [expense] = await history('?type=expense');
    expect(expense).toMatchObject({ source: null, contactName: null });
    expect(await history(`?accountId=${bca}`)).toHaveLength(2);
  });

  it('transaksinya tidak bisa diubah atau dihapus langsung', async () => {
    await budi.createDebt({ contactId: sari, accountId: bca });
    const [{ transactionId }] = await history();
    const body = { type: 'expense', accountId: bca, categoryId: missing, amount: '1', txDate: '2026-12-01' };
    const path = `/transactions/${transactionId}`;
    expect(await budi.call('PUT', path, body)).toMatchObject({ status: 409, code: 'TRANSACTION_LINKED' });
    expect(await budi.call('DELETE', path)).toMatchObject({ status: 409, code: 'TRANSACTION_LINKED' });
  });
});

describe('akses', () => {
  it('tanpa login ditolak', async () => {
    for (const url of ['/contacts', `/contacts/${missing}`, '/debts', `/debts/${missing}`]) {
      expect((await app.inject({ url: `/api/v1${url}` })).statusCode).toBe(401);
    }
  });

  it('data orang lain dan ID yang salah tidak ditemukan', async () => {
    const other = await newDebtUser(app, 'lain@x.com');
    const theirContact = await other.contact('Rina');
    const theirAccount = await other.account();
    const { debtId } = (await other.createDebt({ contactId: theirContact })).data;
    const body = { contactId: theirContact, amount: '1', txDate: '2026-12-01', accountId: null };

    for (const id of [theirContact, missing, 'abc']) {
      for (const res of [
        await budi.call('GET', `/contacts/${id}`),
        await budi.call('PATCH', `/contacts/${id}`, { name: 'X' }),
        await budi.call('DELETE', `/contacts/${id}`),
      ]) expect(res).toMatchObject({ status: 404, code: 'CONTACT_NOT_FOUND' });
    }
    for (const id of [debtId, missing, 'abc']) {
      for (const res of [
        await budi.call('GET', `/debts/${id}`),
        await budi.call('PUT', `/debts/${id}`, { ...body, contactId: sari }),
        await budi.call('DELETE', `/debts/${id}`),
      ]) expect(res).toMatchObject({ status: 404, code: 'DEBT_NOT_FOUND' });
    }
    expect((await budi.createDebt({ contactId: theirContact })).code).toBe('CONTACT_NOT_FOUND');
    expect((await budi.createDebt({ contactId: sari, accountId: theirAccount })).code).toBe('ACCOUNT_NOT_FOUND');
    expect((await budi.call('GET', '/debts')).data).toEqual([]);
    expect(await contacts()).toHaveLength(1);
  });
});
