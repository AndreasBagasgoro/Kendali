import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { transactionsTable, usersTable } from '../src/core/database/schema';
import { dateIn } from '../src/core/time/date-in';
import { resetDb } from './db';
import { type TestUser, expectBalancesMatch, newUser } from './finance-helpers';

let app: FastifyInstance;
let budi: TestUser;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newUser(app);
});
afterEach(() => expectBalancesMatch(budi.userId));
afterAll(() => app.close());

const adjust = (id: string, actualBalance: string) =>
  budi.call('POST', `/accounts/${id}/adjust`, { actualBalance });
const history = () => db.select().from(transactionsTable);

it('semua endpoint akun memerlukan login', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/v1/accounts' });
  expect(res.statusCode).toBe(401);
});

it('akun baru memakai saldo awal dan mata uang dari profil', async () => {
  await db.update(usersTable).set({ currency: 'USD' });
  const { status, data } = await budi.call('POST', '/accounts', {
    name: 'BCA',
    type: 'bank',
    initialBalance: '2500000',
  });
  expect(status).toBe(201);
  expect(data).toEqual({
    accountId: expect.any(String),
    name: 'BCA',
    type: 'bank',
    initialBalance: '2500000.00',
    currentBalance: '2500000.00',
    currency: 'USD',
    isArchived: false,
  });
});

it('menampilkan akun aktif lebih dulu, lalu arsip', async () => {
  const lama = await budi.account('Lama');
  await budi.account('BCA');
  await budi.account('Dompet');
  await budi.call('PATCH', `/accounts/${lama}`, { isArchived: true });
  const { data } = await budi.call('GET', '/accounts');
  expect(data.map((item: { name: string }) => item.name)).toEqual(['BCA', 'Dompet', 'Lama']);
});

it('mengubah nama dan jenis tanpa menyentuh saldo', async () => {
  const id = await budi.account('BCA', '50000');
  const { status, data } = await budi.call('PATCH', `/accounts/${id}`, {
    name: 'GoPay',
    type: 'ewallet',
    currentBalance: '999',
  });
  expect(status).toBe(200);
  expect(data).toMatchObject({ name: 'GoPay', type: 'ewallet', currentBalance: '50000.00' });
});

describe('sesuaikan saldo', () => {
  it.each([
    ['85000', 'adjustment_out', '15000.00'],
    ['120000.50', 'adjustment_in', '20000.50'],
    ['-5000', 'adjustment_out', '105000.00'],
  ])('dari 100.000 ke %s mencatat selisihnya', async (actual, type, amount) => {
    const id = await budi.account('BCA', '100000');
    const { status, data } = await adjust(id, actual);
    expect(status).toBe(200);
    expect(Number(data.currentBalance)).toBe(Number(actual));
    const rows = await history();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type,
      amount,
      categoryId: null,
      txDate: dateIn('Asia/Jakarta'),
    });
  });

  it('nilai yang sama tidak mencatat apa pun', async () => {
    const id = await budi.account('BCA', '100000');
    expect((await adjust(id, '100000.00')).status).toBe(200);
    expect(await history()).toHaveLength(0);
  });

  it('dua penyesuaian bersamaan ke nilai yang sama hanya mencatat satu', async () => {
    const id = await budi.account('BCA', '100000');
    const results = await Promise.all([adjust(id, '70000'), adjust(id, '70000')]);
    expect(results.map((res) => res.status)).toEqual([200, 200]);
    expect(await history()).toHaveLength(1);
    expect(await budi.balance(id)).toBe('70000.00');
  });

  it('akun arsip menolak, lalu menerima setelah diaktifkan lagi', async () => {
    const id = await budi.account();
    await budi.call('PATCH', `/accounts/${id}`, { isArchived: true });
    expect(await adjust(id, '5')).toMatchObject({ status: 409, code: 'ACCOUNT_ARCHIVED' });
    await budi.call('PATCH', `/accounts/${id}`, { isArchived: false });
    expect((await adjust(id, '5')).status).toBe(200);
  });

  it('selisih yang melebihi batas kolom ditolak tanpa mengubah saldo', async () => {
    const id = await budi.account('BCA', '-9999999999999');
    expect(await adjust(id, '9999999999999')).toMatchObject({ status: 400, code: 'AMOUNT_TOO_LARGE' });
    expect(await budi.balance(id)).toBe('-9999999999999.00');
  });
});

describe('hapus akun', () => {
  it('akun yang belum punya riwayat terhapus permanen', async () => {
    const id = await budi.account();
    expect((await budi.call('DELETE', `/accounts/${id}`)).status).toBe(200);
    expect((await budi.call('GET', '/accounts')).data).toEqual([]);
    expect(await budi.call('DELETE', `/accounts/${id}`)).toMatchObject({ status: 404, code: 'ACCOUNT_NOT_FOUND' });
  });

  it('akun yang punya riwayat ditolak, dan riwayatnya tetap ada', async () => {
    const id = await budi.account('BCA', '100000');
    await adjust(id, '85000');
    expect(await budi.call('DELETE', `/accounts/${id}`)).toMatchObject({ status: 409, code: 'ACCOUNT_IN_USE' });
    expect(await history()).toHaveLength(1);
    expect(await budi.balance(id)).toBe('85000.00');
  });

  it('akun tujuan transfer juga dianggap punya riwayat', async () => {
    const [asal, tujuan] = [await budi.account('BCA', '0'), await budi.account('GoPay')];
    await db.insert(transactionsTable).values({
      userId: budi.userId,
      accountId: asal,
      toAccountId: tujuan,
      type: 'transfer_in',
      amount: '1',
      txDate: '2026-12-30',
    });
    expect(await budi.call('DELETE', `/accounts/${tujuan}`)).toMatchObject({ status: 409, code: 'ACCOUNT_IN_USE' });
    await db.delete(transactionsTable);
  });
});

it('akun orang lain dianggap tidak ada', async () => {
  const id = await budi.account();
  const ani = await newUser(app, 'ani@x.com');
  expect((await ani.call('GET', '/accounts')).data).toEqual([]);
  const missing = { status: 404, code: 'ACCOUNT_NOT_FOUND' };
  expect(await ani.call('PATCH', `/accounts/${id}`, { name: 'x' })).toMatchObject(missing);
  expect(await ani.call('POST', `/accounts/${id}/adjust`, { actualBalance: '1' })).toMatchObject(missing);
  expect(await ani.call('DELETE', `/accounts/${id}`)).toMatchObject(missing);
  expect(await budi.call('DELETE', '/accounts/bukan-uuid')).toMatchObject(missing);
  expect(await budi.call('PATCH', '/accounts/bukan-uuid', { name: 'x' })).toMatchObject(missing);
  expect(await budi.balance(id)).toBe('1000000.00');
});

describe('mata uang profil', () => {
  const setCurrency = (currency: string) => budi.call('PATCH', '/users/me', { currency, name: 'Budi S' });

  it('bisa diganti selama belum punya akun', async () => {
    expect(await setCurrency('USD')).toMatchObject({ status: 200, data: { currency: 'USD' } });
  });

  it('terkunci setelah punya akun, dan perubahan lain ikut dibatalkan', async () => {
    await budi.account();
    expect(await setCurrency('USD')).toMatchObject({ status: 409, code: 'CURRENCY_LOCKED' });
    const [user] = await db.select().from(usersTable).where(eq(usersTable.userId, budi.userId));
    expect(user).toMatchObject({ currency: 'IDR', name: 'Budi' });
    expect((await setCurrency('IDR')).status).toBe(200);
  });

  it('mata uang akun tetap sama dengan profil walau keduanya diproses bersamaan', async () => {
    for (let i = 0; i < 8; i++) {
      await resetDb();
      budi = await newUser(app);
      await Promise.all([setCurrency('USD'), budi.account()]);
      const profile = await budi.call('GET', '/users/me');
      const accounts = await budi.call('GET', '/accounts');
      expect(accounts.data[0].currency).toBe(profile.data.currency);
    }
  });
});
