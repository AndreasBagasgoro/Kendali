import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { categoriesTable, transactionsTable, usersTable } from '../src/core/database/schema';
import { resetDb } from './db';
import { type TestUser, newUser } from './finance-helpers';

vi.mock('../src/modules/auth/service/google-verifier', () => ({
  verifyGoogleIdToken: async () => ({
    providerUserId: 'g-ani',
    email: 'ani@x.com',
    emailVerified: true,
    name: 'Ani',
    avatarUrl: '',
  }),
}));

let app: FastifyInstance;
let budi: TestUser;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newUser(app);
});
afterAll(() => app.close());

interface Category {
  categoryId: string;
  name: string;
  type: string;
}

const list = async (user = budi): Promise<Category[]> => (await user.call('GET', '/categories')).data;
const find = async (name: string, type = 'expense', user = budi) =>
  (await list(user)).find((item) => item.name === name && item.type === type)!.categoryId;
const post = (path: string, payload: object) =>
  app.inject({ method: 'POST', url: `/api/v1${path}`, payload });

async function spend(categoryId: string) {
  const accountId = await budi.account('BCA', '-25000');
  await db.insert(transactionsTable).values({
    userId: budi.userId,
    accountId,
    categoryId,
    type: 'expense',
    amount: '25000',
    txDate: '2026-12-30',
  });
}

describe('kategori bawaan', () => {
  it('pengguna baru mendapat 8 kategori pengeluaran dan 4 pemasukan', async () => {
    const items = await list();
    const names = (type: string) => items.filter((item) => item.type === type).map((item) => item.name).sort();
    expect(names('expense')).toEqual(
      ['Belanja', 'Hiburan', 'Kesehatan', 'Lainnya', 'Makan & minum', 'Pendidikan', 'Tagihan', 'Transportasi'],
    );
    expect(names('income')).toEqual(['Bonus', 'Gaji', 'Hadiah', 'Lainnya']);
  });

  it.each([
    ['email', '/auth/register', { email: 'ani@x.com', name: 'Ani', password: 'password-1' }],
    ['Google', '/auth/oauth/google', { idToken: 'ani' }],
  ])('ikut dibuat saat mendaftar lewat %s', async (_label, path, payload) => {
    const userId = (await post(path, payload)).json().data.user.userId;
    expect(await db.$count(categoriesTable, eq(categoriesTable.userId, userId))).toBe(12);
  });

  it('bila gagal dibuat, penggunanya juga tidak tersimpan', async () => {
    await db.execute(sql`ALTER TABLE categories ADD CONSTRAINT tes_gagal CHECK (name <> 'Gaji') NOT VALID`);
    try {
      const res = await post('/auth/register', { email: 'ani@x.com', name: 'Ani', password: 'password-1' });
      expect(res.statusCode).toBe(500);
      await expect(newUser(app, 'cici@x.com')).rejects.toThrow();
      expect(await db.$count(usersTable)).toBe(1);
    } finally {
      await db.execute(sql`ALTER TABLE categories DROP CONSTRAINT tes_gagal`);
    }
  });
});

describe('buat dan ubah', () => {
  it('menyimpan kategori sendiri', async () => {
    const { status, data } = await budi.call('POST', '/categories', {
      name: ' Kopi ',
      type: 'expense',
      icon: 'food',
      color: '#1F3C9A',
    });
    expect(status).toBe(201);
    expect(data).toEqual({
      categoryId: expect.any(String),
      name: 'Kopi',
      type: 'expense',
      icon: 'food',
      color: '#1F3C9A',
      isDefault: false,
    });
    expect((await list()).map((item) => item.name)).toContain('Kopi');
  });

  it('nama yang sama ditolak tanpa membedakan huruf besar, kecuali jenisnya berbeda', async () => {
    const exists = { status: 409, code: 'CATEGORY_EXISTS' };
    expect(await budi.call('POST', '/categories', { name: 'belanja', type: 'expense' })).toMatchObject(exists);
    expect((await budi.call('POST', '/categories', { name: 'Belanja', type: 'income' })).status).toBe(201);
    const id = await find('Hiburan');
    expect(await budi.call('PATCH', `/categories/${id}`, { name: 'BELANJA' })).toMatchObject(exists);
  });

  it('mengubah nama kategori bawaan, termasuk hanya huruf besarnya', async () => {
    const id = await find('Belanja');
    const { status, data } = await budi.call('PATCH', `/categories/${id}`, { name: 'BELANJA', type: 'income' });
    expect(status).toBe(200);
    expect(data).toMatchObject({ name: 'BELANJA', type: 'expense', icon: 'shopping' });
  });
});

describe('hapus', () => {
  it('kategori yang belum dipakai langsung terhapus', async () => {
    const id = await find('Hiburan');
    expect((await budi.call('DELETE', `/categories/${id}`)).status).toBe(200);
    expect(await list()).toHaveLength(11);
    expect(await budi.call('DELETE', `/categories/${id}`)).toMatchObject({ status: 404, code: 'CATEGORY_NOT_FOUND' });
  });

  it('kategori yang dipakai harus dipindahkan transaksinya', async () => {
    const [from, to] = [await find('Hiburan'), await find('Belanja')];
    await spend(from);
    expect(await budi.call('DELETE', `/categories/${from}`)).toMatchObject({ status: 409, code: 'CATEGORY_IN_USE' });
    expect((await budi.call('DELETE', `/categories/${from}?moveTo=${to}`)).status).toBe(200);
    const [transaction] = await db.select().from(transactionsTable);
    expect(transaction.categoryId).toBe(to);
    expect(await list()).toHaveLength(11);
  });

  it('menolak pengganti yang tidak sesuai tanpa memindahkan apa pun', async () => {
    const from = await find('Hiburan');
    await spend(from);
    const ani = await newUser(app, 'ani@x.com');
    const remove = (moveTo: string) => budi.call('DELETE', `/categories/${from}?moveTo=${moveTo}`);

    expect(await remove(await find('Gaji', 'income'))).toMatchObject({ status: 400, code: 'CATEGORY_TYPE_MISMATCH' });
    expect(await remove(from)).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    expect(await remove('bukan-uuid')).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    expect(await remove(await find('Belanja', 'expense', ani))).toMatchObject({ status: 404, code: 'CATEGORY_NOT_FOUND' });

    const [transaction] = await db.select().from(transactionsTable);
    expect(transaction.categoryId).toBe(from);
    expect(await list()).toHaveLength(12);
  });
});

it('kategori orang lain dianggap tidak ada', async () => {
  const ani = await newUser(app, 'ani@x.com');
  const id = await find('Belanja');
  const missing = { status: 404, code: 'CATEGORY_NOT_FOUND' };
  expect((await list(ani)).map((item) => item.categoryId)).not.toContain(id);
  expect(await ani.call('PATCH', `/categories/${id}`, { name: 'x' })).toMatchObject(missing);
  expect(await ani.call('DELETE', `/categories/${id}`)).toMatchObject(missing);
  expect(await budi.call('PATCH', '/categories/bukan-uuid', { name: 'x' })).toMatchObject(missing);
  expect(await list()).toHaveLength(12);
});

it('semua endpoint kategori memerlukan login', async () => {
  expect((await app.inject({ method: 'GET', url: '/api/v1/categories' })).statusCode).toBe(401);
});
