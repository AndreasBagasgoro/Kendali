import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { resetDb } from './db';
import { type DebtUser, newDebtUser } from './debt-helpers';

const HEADER = 'Tanggal;Jenis;Akun;Akun tujuan;Kategori;Nominal;Biaya admin;Teman;Catatan';

let app: FastifyInstance;
let budi: DebtUser;
let bca: string;
let gopay: string;
let makan: string;

beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  budi = await newDebtUser(app);
  bca = await budi.account('BCA', '1000000');
  gopay = await budi.account('GoPay', '0');
  makan = await budi.category('Makan & minum');
});
afterAll(() => app.close());

const download = (query = '', user = budi) =>
  app.inject({
    url: `/api/v1/transactions/export${query}`,
    headers: { authorization: `Bearer ${jwt.sign({ sub: user.userId }, process.env.JWT_SECRET!)}` },
  });
/** Isi CSV tanpa BOM dan tanpa baris judul. */
const content = async (query?: string) => (await download(query)).body.slice(1 + HEADER.length + 2);
const record = async (body: object) => {
  const res = await budi.call('POST', '/transactions', {
    type: 'expense', categoryId: makan, accountId: bca, amount: '1000', txDate: '2026-12-10',
    clientRequestId: crypto.randomUUID(), ...body,
  });
  expect(res.status).toBe(201);
};

describe('isi', () => {
  it('berupa unduhan yang dikenali Excel', async () => {
    const res = await download();
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment; filename="kendali-transaksi.csv"');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toBe(`\uFEFF${HEADER}\r\n`);
  });

  it('setiap jenis transaksi, terbaru lebih dulu', async () => {
    const ani = await budi.contact('Ani');
    await record({ txDate: '2026-12-01', amount: '25000.50', note: 'soto' });
    await record({ txDate: '2026-12-02', type: 'income', categoryId: await budi.category('Gaji'), amount: '5000000' });
    await record({ txDate: '2026-12-03', type: 'transfer', toAccountId: gopay, amount: '100000', feeAmount: '2500' });
    const debt = await budi.createDebt({ contactId: ani, accountId: bca, txDate: '2026-12-04', note: 'Bensin' });
    await budi.call('POST', `/debts/${debt.data.debtId}/payments`, {
      kind: 'payment', amount: '50000', txDate: '2026-12-05', accountId: gopay, clientRequestId: crypto.randomUUID(),
    });
    await budi.call('POST', '/splits', {
      title: 'Nonton', total: '90000', txDate: '2026-12-06', categoryId: makan, payer: { contactId: ani },
      shares: [{ contactId: null, amount: '40000' }, { contactId: ani, amount: '50000' }],
      clientRequestId: crypto.randomUUID(),
    });
    expect((await content()).split('\r\n')).toEqual([
      '2026-12-06;Pengeluaran;;;Makan & minum;40000,00;0,00;Ani;Nonton',
      '2026-12-05;Utang-piutang masuk;GoPay;;;50000,00;0,00;Ani;Bensin',
      '2026-12-04;Utang-piutang keluar;BCA;;;200000,00;0,00;Ani;Bensin',
      '2026-12-03;Transfer;BCA;GoPay;;100000,00;2500,00;;',
      '2026-12-02;Pemasukan;BCA;;Gaji;5000000,00;0,00;;',
      '2026-12-01;Pengeluaran;BCA;;Makan & minum;25000,50;0,00;;soto',
      '',
    ]);
    // Dari sisi akun tujuan, arah transfernya tetap sama.
    expect(await content(`?accountId=${gopay}&type=transfer`)).toBe(
      '2026-12-03;Transfer;BCA;GoPay;;100000,00;2500,00;;\r\n',
    );
  });

  it('penyesuaian saldo naik dan turun', async () => {
    await budi.call('POST', `/accounts/${bca}/adjust`, { actualBalance: '900000' });
    await budi.call('POST', `/accounts/${bca}/adjust`, { actualBalance: '950000' });
    const rows = (await content()).split('\r\n').map((line) => line.split(';').slice(1, 6).join(';'));
    expect(rows.slice(0, 2)).toEqual(['Penyesuaian masuk;BCA;;;50000,00', 'Penyesuaian keluar;BCA;;;100000,00']);
  });

  it.each([
    ['a;b', '"a;b"'],
    ['kata "besar"', '"kata ""besar"""'],
    ['baris 1\nbaris 2', '"baris 1\nbaris 2"'],
    ['=HYPERLINK("http://x";"klik")', '"\'=HYPERLINK(""http://x"";""klik"")"'],
    ['+62812', "'+62812"],
    ['-5', "'-5"],
    ['@SUM(A1)', "'@SUM(A1)"],
  ])('catatan %j aman', async (note, cell) => {
    await record({ note });
    expect(await content()).toBe(`2026-12-10;Pengeluaran;BCA;;Makan & minum;1000,00;0,00;;${cell}\r\n`);
  });

  it('nama akun dan kategori juga diamankan', async () => {
    await budi.call('PATCH', `/accounts/${bca}`, { name: '=1+1' });
    await budi.call('PATCH', `/categories/${makan}`, { name: 'Makan; minum' });
    await record({});
    expect(await content()).toContain(`;'=1+1;;"Makan; minum";`);
  });
});

describe('saringan', () => {
  it('sama dengan daftar transaksi', async () => {
    await record({ note: 'satu', txDate: '2026-12-01' });
    await record({ note: 'dua', txDate: '2026-12-15' });
    await record({ note: 'tiga', txDate: '2026-12-15', accountId: gopay });
    const found = await content(`?from=2026-12-10&to=2026-12-31&type=expense&categoryId=${makan}&accountId=${bca}`);
    expect(found.split('\r\n').map((line) => line.split(';').at(-1))).toEqual(['dua', '']);
  });

  it('tanggal terbalik ditolak', async () => {
    const res = await download('?from=2026-12-31&to=2026-12-01');
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });
});

it('paling banyak 25.000 baris', async () => {
  const fill = (count: number, date: string) => db.execute(sql`
    INSERT INTO transactions (user_id, account_id, category_id, type, amount, tx_date)
    SELECT ${budi.userId}, ${bca}, ${makan}, 'expense', 1, ${date}::date FROM generate_series(1, ${count}::int)`);
  await fill(25_000, '2026-12-01');
  expect((await content()).match(/\r\n/g)).toHaveLength(25_000);
  await fill(1, '2026-11-01');
  const res = await download();
  expect(res.statusCode).toBe(400);
  expect(res.json().error.code).toBe('EXPORT_TOO_LARGE');
  expect((await download('?from=2026-12-01')).statusCode).toBe(200);
}, 30_000); // Mengisi 25.000 baris butuh beberapa detik.

it('hanya milik sendiri, dan perlu login', async () => {
  await record({ note: 'rahasia' });
  const ani = await newDebtUser(app, 'ani@x.com');
  expect((await download('', ani)).body).toBe(`\uFEFF${HEADER}\r\n`);
  expect((await app.inject({ url: '/api/v1/transactions/export' })).statusCode).toBe(401);
});
