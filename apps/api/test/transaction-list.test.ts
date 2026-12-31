import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { resetDb } from './db';
import { type TestUser, expectBalancesMatch, newUser } from './finance-helpers';

let app: FastifyInstance;
let budi: TestUser;
let bca: string;
let gopay: string;
let makan: string;
let gaji: string;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newUser(app);
  bca = await budi.account('BCA', '1000000');
  gopay = await budi.account('GoPay', '0');
  const { data } = await budi.call('GET', '/categories');
  const categoryId = (name: string) => data.find((item: { name: string }) => item.name === name).categoryId;
  [makan, gaji] = [categoryId('Makan & minum'), categoryId('Gaji')];
});
afterAll(() => app.close());

const record = async (note: string, body: object) => {
  const res = await budi.call('POST', '/transactions', {
    accountId: bca,
    amount: '1000',
    note,
    clientRequestId: crypto.randomUUID(),
    ...body,
  });
  expect(res.status).toBe(201);
  return res.data.transactionId as string;
};
const list = (query: Record<string, string> = {}, user = budi) =>
  user.call('GET', `/transactions?${new URLSearchParams(query)}`);
const notes = async (query?: Record<string, string>) =>
  (await list(query)).data.items.map((item: { note: string | null }) => item.note);

/** Lima transaksi dengan jenis, akun, dan tanggal yang berbeda, ditambah satu penyesuaian hari ini. */
async function seed() {
  await record('soto', { type: 'expense', categoryId: makan, txDate: '2026-12-10', amount: '25000' });
  await record('gaji', { type: 'income', categoryId: gaji, txDate: '2026-12-01', amount: '5000000' });
  await record('isi', { type: 'transfer', toAccountId: gopay, txDate: '2026-12-05', amount: '100000', feeAmount: '2500' });
  await record('kopi', { type: 'expense', categoryId: makan, accountId: gopay, txDate: '2026-12-10', amount: '18000.50' });
  await record('lama', { type: 'expense', categoryId: makan, txDate: '2026-11-30' });
}

describe('riwayat', () => {
  it('terbaru lebih dulu, dan transfer hanya tampil sekali', async () => {
    await seed();
    const { status, data } = await list();
    expect(status).toBe(200);
    expect(data.items.map((item: { note: string }) => item.note)).toEqual(['kopi', 'soto', 'isi', 'gaji', 'lama']);
    expect(data.nextCursor).toBeNull();
    expect(data.items[2]).toEqual({
      source: null,
      contactName: null,
      transactionId: expect.any(String),
      type: 'transfer_out',
      accountId: bca,
      counterpartAccountId: gopay,
      categoryId: null,
      amount: '100000.00',
      feeAmount: '2500.00',
      note: 'isi',
      txDate: '2026-12-05',
    });
  });

  it('setiap filter dan gabungannya', async () => {
    await seed();
    await budi.call('POST', `/accounts/${gopay}/adjust`, { actualBalance: '1' });
    expect(await notes({ from: '2026-12-05', to: '2026-12-10' })).toEqual(['kopi', 'soto', 'isi']);
    expect(await notes({ to: '2026-11-30' })).toEqual(['lama']);
    expect(await notes({ type: 'expense' })).toEqual(['kopi', 'soto', 'lama']);
    expect(await notes({ type: 'transfer' })).toEqual(['isi']);
    expect(await notes({ type: 'adjustment' })).toEqual([null]);
    expect(await notes({ categoryId: gaji })).toEqual(['gaji']);
    expect(await notes({ accountId: gopay })).toEqual([null, 'kopi', 'isi']);
    expect(await notes({ accountId: gopay, type: 'expense', from: '2026-12-01' })).toEqual(['kopi']);
    expect(await notes({ accountId: gopay, categoryId: gaji })).toEqual([]);
  });

  it('dilihat dari akun tujuan, transfer tampil sebagai uang masuk', async () => {
    await seed();
    const { data } = await list({ accountId: gopay, type: 'transfer' });
    expect(data.items).toHaveLength(1);
    expect(data.items[0]).toMatchObject({ type: 'transfer_in', counterpartAccountId: bca });
  });

  it.each<Record<string, string>>([{ limit: '0' }, { from: '2026-02-30' }, { cursor: 'rusak' }, { type: 'x' }, { from: '2026-12-02', to: '2026-12-01' }])(
    'filter %j ditolak dengan pesan',
    async (query) => {
      expect(await list(query)).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    },
  );

  it.each([
    '2026-02-30|2026-12-01T00:00:00.000000|0b8f6f8e-3c1d-4b8e-9a59-0c1f5f1f7a01',
    '2026-12-01|2026-12-01T25:00:00.000000|0b8f6f8e-3c1d-4b8e-9a59-0c1f5f1f7a01',
    "2026-12-01|2026-12-01T00:00:00.000000|' OR 1=1",
  ])('penanda halaman buatan sendiri ditolak: %s', async (value) => {
    const cursor = Buffer.from(value).toString('base64url');
    expect(await list({ cursor })).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});

describe('halaman berikutnya', () => {
  /** 65 transaksi pada tanggal yang sama; waktunya hanya berselisih mikrodetik dan sebagian kembar. */
  const seedMany = () =>
    db.execute(sql`
      INSERT INTO transactions (user_id, account_id, category_id, type, amount, note, tx_date, created_at)
      SELECT ${budi.userId}, ${bca}, ${makan}, 'expense', 1, i::text, '2026-12-10',
             timestamp '2026-12-10 08:00:00' + (i / 2) * interval '1 microsecond'
      FROM generate_series(1, 65) AS i`);

  async function readAll(onPage?: (page: number, items: { transactionId: string }[]) => Promise<void>) {
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let page = 1; page === 1 || cursor; page++) {
      const { data }: { data: any } = await list({ limit: '10', ...(cursor && { cursor }) });
      seen.push(...data.items.map((item: { note: string }) => item.note));
      cursor = data.nextCursor;
      await onPage?.(page, data.items);
    }
    return seen;
  }

  it('membaca semuanya tepat satu kali', async () => {
    await seedMany();
    const seen = await readAll();
    expect(seen).toHaveLength(65);
    expect(new Set(seen).size).toBe(65);
  });

  it('tidak melewatkan apa pun walau ada yang dihapus atau ditambah di antara dua halaman', async () => {
    await seedMany();
    const seen = await readAll(async (page, items) => {
      if (page !== 2) return;
      await db.execute(sql`DELETE FROM transactions WHERE transaction_id = ${items.at(-1)!.transactionId}`);
      await record('baru', { type: 'expense', categoryId: makan, txDate: '2026-12-11' });
    });
    expect(seen).toHaveLength(65);
    expect(new Set(seen).size).toBe(65);
  });

  it('halaman yang pas penuh tidak menawarkan halaman kosong', async () => {
    await seedMany();
    const { data } = await list({ limit: '65' });
    expect(data.items).toHaveLength(65);
    expect(data.nextCursor).toBeNull();
  });
});

describe('ringkasan', () => {
  const summary = async (query: Record<string, string> = {}, user = budi) =>
    (await user.call('GET', `/transactions/summary?${new URLSearchParams(query)}`)).data;

  it('biaya transfer masuk pengeluaran; transfer dan penyesuaian tidak', async () => {
    await seed();
    expect(await summary({ from: '2026-12-01', to: '2026-12-10' })).toEqual({
      income: '5000000.00',
      expense: '45500.50',
      adjustment: '0.00',
    });
    expect(await summary({ from: '2026-12-05', to: '2026-12-05' })).toMatchObject({ income: '0.00', expense: '2500.00' });
  });

  it('tanpa transaksi hasilnya nol', async () => {
    expect(await summary()).toEqual({ income: '0.00', expense: '0.00', adjustment: '0.00' });
  });

  it('perubahan total saldo = pemasukan - pengeluaran + penyesuaian', async () => {
    await seed();
    await budi.call('POST', `/accounts/${bca}/adjust`, { actualBalance: '5000000' });
    await budi.call('POST', `/accounts/${gopay}/adjust`, { actualBalance: '99999.99' });
    const { income, expense, adjustment } = await summary();
    const { rows } = await db.execute(sql`
      SELECT sum(current_balance - initial_balance) = ${income}::numeric - ${expense}::numeric + ${adjustment}::numeric AS cocok
      FROM accounts`);
    expect(rows).toEqual([{ cocok: true }]);
    expect(adjustment).toMatch(/^-/);
    await expectBalancesMatch(budi.userId);
  });

  it('data orang lain tidak pernah ikut', async () => {
    await seed();
    const ani = await newUser(app, 'ani@x.com');
    expect((await list({}, ani)).data).toEqual({ items: [], nextCursor: null });
    expect((await list({ accountId: bca }, ani)).data.items).toEqual([]);
    expect(await summary({}, ani)).toEqual({ income: '0.00', expense: '0.00', adjustment: '0.00' });
  });
});
