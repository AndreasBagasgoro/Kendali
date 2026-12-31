import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { transactionsTable, usersTable } from '../src/core/database/schema';
import { resetDb } from './db';
import { type TestUser, expectBalancesMatch, newUser } from './finance-helpers';

let app: FastifyInstance;
let budi: TestUser;
let bca: string;
let makan: string;
let gaji: string;

beforeAll(async () => {
  app = await buildApp(getConfig());
});

async function setup() {
  await resetDb();
  budi = await newUser(app);
  bca = await budi.account('BCA', '100000');
  [makan, gaji] = [await categoryOf(budi, 'Makan & minum'), await categoryOf(budi, 'Gaji')];
}
beforeEach(setup);
afterEach(async () => {
  vi.useRealTimers();
  await expectBalancesMatch(budi.userId);
});
afterAll(() => app.close());

async function categoryOf(user: TestUser, name: string): Promise<string> {
  const { data } = await user.call('GET', '/categories');
  return data.find((item: { name: string }) => item.name === name).categoryId;
}

const expense = (changes: object = {}) => ({
  type: 'expense',
  accountId: bca,
  categoryId: makan,
  amount: '25000',
  txDate: '2026-12-01',
  note: 'nasi goreng',
  ...changes,
});
const create = (body: object = expense(), clientRequestId: string = crypto.randomUUID()) =>
  budi.call('POST', '/transactions', { ...body, clientRequestId });
const createId = async (body?: object): Promise<string> => (await create(body)).data.transactionId;
const count = () => db.$count(transactionsTable);

describe('catat', () => {
  it('pengeluaran mengurangi saldo', async () => {
    const { status, data } = await create();
    expect(status).toBe(201);
    expect(data).toEqual({
      source: null,
      contactName: null,
      transactionId: expect.any(String),
      type: 'expense',
      accountId: bca,
      counterpartAccountId: null,
      categoryId: makan,
      amount: '25000.00',
      feeAmount: '0.00',
      note: 'nasi goreng',
      txDate: '2026-12-01',
    });
    expect(await budi.balance(bca)).toBe('75000.00');
    expect((await budi.call('GET', `/transactions/${data.transactionId}`)).data).toEqual(data);
  });

  it('pemasukan menambah saldo', async () => {
    await create(expense({ type: 'income', categoryId: gaji, amount: '0.10' }));
    await create(expense({ type: 'income', categoryId: gaji, amount: '0.20' }));
    expect(await budi.balance(bca)).toBe('100000.30');
  });

  it('saldo boleh menjadi negatif', async () => {
    expect((await create(expense({ amount: '150000' }))).status).toBe(201);
    expect(await budi.balance(bca)).toBe('-50000.00');
  });

  it('20 pengeluaran bersamaan semuanya mengurangi saldo', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => create(expense({ amount: '1000' }))));
    expect(results.every((res) => res.status === 201)).toBe(true);
    expect(await budi.balance(bca)).toBe('80000.00');
  });

  it('bila saldo gagal diubah, transaksinya juga tidak tersimpan', async () => {
    const id = await createId();
    await db.execute(sql`ALTER TABLE accounts ADD CONSTRAINT tes_gagal CHECK (current_balance >= 0)`);
    try {
      expect((await create(expense({ amount: '500000' }))).status).toBe(500);
      expect((await budi.call('PUT', `/transactions/${id}`, expense({ amount: '500000' }))).status).toBe(500);
    } finally {
      await db.execute(sql`ALTER TABLE accounts DROP CONSTRAINT tes_gagal`);
    }
    expect(await count()).toBe(1);
    expect(await budi.balance(bca)).toBe('75000.00');
  });

  it('saldo yang melebihi batas ditolak dengan pesan yang jelas', async () => {
    const result = await create(expense({ type: 'income', categoryId: gaji, amount: '9999999999999' }));
    expect(result).toMatchObject({ status: 400, code: 'AMOUNT_TOO_LARGE' });
    expect(await count()).toBe(0);
  });
});

describe('permintaan ulang', () => {
  it('yang dikirim berurutan hanya tercatat sekali, walau akunnya sudah diarsipkan', async () => {
    const requestId = crypto.randomUUID();
    const first = await create(expense(), requestId);
    await budi.call('PATCH', `/accounts/${bca}`, { isArchived: true });
    const second = await create(expense(), requestId);
    expect(second).toEqual({ ...first, status: 200 });
    expect(await budi.balance(bca)).toBe('75000.00');
  });

  it('yang dikirim bersamaan hanya tercatat sekali', async () => {
    const requestId = crypto.randomUUID();
    const results = await Promise.all(Array.from({ length: 5 }, () => create(expense(), requestId)));
    expect(results.map((res) => res.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(results.map((res) => res.data.transactionId)).size).toBe(1);
    expect(await budi.balance(bca)).toBe('75000.00');
  });
});

describe('ubah dan hapus', () => {
  const update = (id: string, changes: object = {}) => budi.call('PUT', `/transactions/${id}`, expense(changes));

  it('mengubah nominal menyesuaikan saldo', async () => {
    const id = await createId();
    const { status, data } = await update(id, { amount: '40000', note: null });
    expect(status).toBe(200);
    expect(data).toMatchObject({ transactionId: id, amount: '40000.00', note: null });
    expect(await budi.balance(bca)).toBe('60000.00');
  });

  it('memindahkan ke akun lain mengembalikan saldo akun lama', async () => {
    const gopay = await budi.account('GoPay', '50000');
    await update(await createId(), { accountId: gopay, amount: '10000' });
    expect(await budi.balance(bca)).toBe('100000.00');
    expect(await budi.balance(gopay)).toBe('40000.00');
  });

  it('menghapus mengembalikan saldo', async () => {
    const id = await createId();
    expect((await budi.call('DELETE', `/transactions/${id}`)).status).toBe(200);
    expect(await budi.balance(bca)).toBe('100000.00');
    expect(await budi.call('DELETE', `/transactions/${id}`)).toMatchObject({ status: 404, code: 'TRANSACTION_NOT_FOUND' });
  });

  it('ubah dan hapus bersamaan tidak merusak saldo', async () => {
    const id = await createId();
    const results = await Promise.all([
      update(id, { amount: '1000' }),
      budi.call('DELETE', `/transactions/${id}`),
      update(id, { amount: '2000' }),
      budi.call('DELETE', `/transactions/${id}`),
    ]);
    expect(results.every((res) => [200, 404].includes(res.status))).toBe(true);
    expect(await budi.balance(bca)).toBe('100000.00');
  });

  it('mengubah transaksi sambil menghapus kategorinya tidak saling mengunci', async () => {
    const belanja = await categoryOf(budi, 'Belanja');
    const ids = await Promise.all(Array.from({ length: 6 }, () => createId()));
    const results = await Promise.all([
      ...ids.map((id) => update(id, { amount: '100' })),
      budi.call('DELETE', `/categories/${makan}?moveTo=${belanja}`),
    ]);
    expect(results.every((res) => [200, 404].includes(res.status))).toBe(true);
  });

  it('30 perubahan bersamaan tidak menghabiskan koneksi database', async () => {
    const id = await createId();
    const results = await Promise.all(Array.from({ length: 30 }, () => update(id, { amount: '500' })));
    expect(results.every((res) => res.status === 200)).toBe(true);
    expect(await budi.balance(bca)).toBe('99500.00');
  });

  it('jenis transaksi tidak bisa diubah', async () => {
    const id = await createId();
    expect(await update(id, { type: 'income', categoryId: gaji })).toMatchObject({ status: 400, code: 'TYPE_LOCKED' });
  });

  it('penyesuaian saldo tidak bisa diubah, tetapi bisa dihapus', async () => {
    await budi.call('POST', `/accounts/${bca}/adjust`, { actualBalance: '70000' });
    const [{ transactionId }] = await db.select().from(transactionsTable);
    expect(await update(transactionId)).toMatchObject({ status: 400, code: 'TYPE_LOCKED' });
    expect((await budi.call('DELETE', `/transactions/${transactionId}`)).status).toBe(200);
    expect(await budi.balance(bca)).toBe('100000.00');
  });
});

describe('akun arsip', () => {
  const archive = (id: string) => budi.call('PATCH', `/accounts/${id}`, { isArchived: true });

  it('tidak bisa dipakai untuk transaksi baru atau pindahan', async () => {
    const gopay = await budi.account('GoPay');
    const id = await createId();
    await archive(gopay);
    const archived = { status: 409, code: 'ACCOUNT_ARCHIVED' };
    expect(await create(expense({ accountId: gopay }))).toMatchObject(archived);
    expect(await budi.call('PUT', `/transactions/${id}`, expense({ accountId: gopay }))).toMatchObject(archived);
  });

  it('transaksi lamanya masih bisa diperbaiki dan dihapus', async () => {
    const id = await createId();
    await archive(bca);
    const { status, data } = await budi.call('PUT', `/transactions/${id}`, expense({ note: 'soto' }));
    expect(status).toBe(200);
    expect(data.note).toBe('soto');
    expect((await budi.call('DELETE', `/transactions/${id}`)).status).toBe(200);
  });
});

describe('kategori', () => {
  it('harus sejenis dengan transaksinya', async () => {
    const mismatch = { status: 400, code: 'CATEGORY_TYPE_MISMATCH' };
    expect(await create(expense({ categoryId: gaji }))).toMatchObject(mismatch);
    expect(await budi.call('PUT', `/transactions/${await createId()}`, expense({ categoryId: gaji }))).toMatchObject(mismatch);
  });
});

describe('tanggal', () => {
  it('besok ditolak, menurut zona waktu pengguna', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T16:00:00Z') });
    await setup();
    const besok = expense({ txDate: '2026-12-31' });
    expect(await create(besok)).toMatchObject({ status: 400, code: 'DATE_IN_FUTURE' });
    expect((await create(expense({ txDate: '2026-12-30' }))).status).toBe(201);

    await db.update(usersTable).set({ timezone: 'Asia/Jayapura' });
    const { status, data } = await create(besok);
    expect(status).toBe(201);

    // Setelah pindah zona, catatannya masih bisa diubah selama tanggalnya tetap.
    await db.update(usersTable).set({ timezone: 'Asia/Jakarta' });
    const update = (body: object) => budi.call('PUT', `/transactions/${data.transactionId}`, body);
    expect((await update({ ...besok, note: 'soto' })).status).toBe(200);
    expect(await update({ ...besok, txDate: '2027-01-01' })).toMatchObject({ code: 'DATE_IN_FUTURE' });
  });
});

it('data orang lain dianggap tidak ada', async () => {
  const ani = await newUser(app, 'ani@x.com');
  const id = await createId();
  const aniAccount = await ani.account();
  const aniCategory = await categoryOf(ani, 'Belanja');

  const missing = { status: 404, code: 'TRANSACTION_NOT_FOUND' };
  expect(await ani.call('GET', `/transactions/${id}`)).toMatchObject(missing);
  expect(await ani.call('DELETE', `/transactions/${id}`)).toMatchObject(missing);
  const own = expense({ accountId: aniAccount, categoryId: aniCategory });
  expect(await ani.call('PUT', `/transactions/${id}`, own)).toMatchObject(missing);
  expect(await budi.call('GET', '/transactions/bukan-uuid')).toMatchObject(missing);

  expect(await create(expense({ accountId: aniAccount }))).toMatchObject({ status: 404, code: 'ACCOUNT_NOT_FOUND' });
  expect(await create(expense({ categoryId: aniCategory }))).toMatchObject({ status: 404, code: 'CATEGORY_NOT_FOUND' });
  expect(await budi.call('PUT', `/transactions/${id}`, expense({ accountId: aniAccount }))).toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
  expect(await budi.balance(bca)).toBe('75000.00');
  await expectBalancesMatch(ani.userId);
});

it('semua endpoint transaksi memerlukan login', async () => {
  const res = await app.inject({ method: 'POST', url: '/api/v1/transactions', payload: {} });
  expect(res.statusCode).toBe(401);
});
