import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { resetDb } from './db';
import { type DebtUser, newDebtUser } from './debt-helpers';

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
  bca = await budi.account('BCA', '10000000');
  gopay = await budi.account('GoPay', '0');
  [makan, transport, gaji] = [
    await budi.category('Makan & minum'),
    await budi.category('Transportasi'),
    await budi.category('Gaji'),
  ];
});
afterEach(() => vi.useRealTimers());
afterAll(() => app.close());

const record = async (body: object, user = budi) => {
  const res = await user.call('POST', '/transactions', {
    accountId: bca,
    txDate: '2026-12-10',
    clientRequestId: crypto.randomUUID(),
    ...body,
  });
  expect(res.status).toBe(201);
};
const spend = (amount: string, txDate = '2026-12-10', categoryId = makan) =>
  record({ type: 'expense', amount, txDate, categoryId });
const earn = (amount: string, txDate = '2026-12-01') => record({ type: 'income', amount, txDate, categoryId: gaji });
const report = (month?: string, user = budi) => user.call('GET', `/reports/monthly${month ? `?month=${month}` : ''}`);

describe('angka bulanan', () => {
  it('mengikuti aturan 5.1 dan sama dengan ringkasan transaksi', async () => {
    await earn('5000000');
    await spend('150000.50');
    await spend('50000', '2026-12-31', transport);
    await spend('999', '2026-11-30');
    await spend('888', '2027-01-01');
    await record({ type: 'transfer', toAccountId: gopay, amount: '100000', feeAmount: '2500' });
    // Meminjamkan dan melunasi tidak mengubah pemasukan maupun pengeluaran.
    const ani = await budi.contact('Ani');
    const debt = await budi.createDebt({ contactId: ani, accountId: bca });
    await budi.call('POST', `/debts/${debt.data.debtId}/payments`, {
      kind: 'payment', amount: '200000', txDate: '2026-12-05', accountId: bca, clientRequestId: crypto.randomUUID(),
    });
    // Hanya bagian saya dari split bill yang menjadi pengeluaran.
    const split = await budi.call('POST', '/splits', {
      title: 'Makan malam', total: '300000', txDate: '2026-12-20', categoryId: makan, payer: { contactId: ani },
      shares: [{ contactId: null, amount: '100000' }, { contactId: ani, amount: '200000' }],
      clientRequestId: crypto.randomUUID(),
    });
    expect(split.status).toBe(201);

    const { status, data } = await report('2026-12');
    expect(status).toBe(200);
    expect(data).toMatchObject({
      month: '2026-12',
      income: '5000000.00',
      expense: '302500.50',
      adjustment: '0.00',
      savingsRate: 94,
      expenses: [
        { categoryId: makan, name: 'Makan & minum', amount: '250000.50' },
        { categoryId: transport, name: 'Transportasi', amount: '50000.00' },
        { categoryId: null, name: 'Biaya admin', amount: '2500.00' },
      ],
    });
    const summary = (await budi.call('GET', '/transactions/summary?from=2026-12-01&to=2026-12-31')).data;
    expect({ income: data.income, expense: data.expense, adjustment: data.adjustment }).toEqual(summary);
    expect(data.trend.at(-1)).toEqual({ month: '2026-12', income: data.income, expense: data.expense });
  });

  it('penyesuaian saldo ditampilkan terpisah', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T05:00:00Z') });
    await budi.call('POST', `/accounts/${bca}/adjust`, { actualBalance: '9990000' });
    expect((await report('2026-12')).data).toMatchObject({
      income: '0.00', expense: '0.00', adjustment: '-10000.00', savingsRate: null, expenses: [],
    });
  });

  it.each([
    ['1000000', '250000', 75],
    ['1000000', '1500000', -50],
    ['1000000', '1000000', 0],
    [null, '1000', null],
  ])('pemasukan %s dan pengeluaran %s: rasio %s', async (income, expense, savingsRate) => {
    if (income) await earn(income);
    await spend(expense);
    expect((await report('2026-12')).data.savingsRate).toBe(savingsRate);
  });
});

describe('tren', () => {
  it('memuat 12 bulan berurutan melewati tahun baru; bulan kosong bernilai 0', async () => {
    await spend('1000', '2025-03-31');
    await spend('2000', '2025-02-28');
    await earn('7000', '2026-02-28');
    const { trend } = (await report('2026-02')).data;
    expect(trend.map((item: { month: string }) => item.month)).toEqual([
      '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08',
      '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02',
    ]);
    expect(trend[0]).toEqual({ month: '2025-03', income: '0.00', expense: '1000.00' });
    expect(trend[1]).toEqual({ month: '2025-04', income: '0.00', expense: '0.00' });
    expect(trend[11]).toEqual({ month: '2026-02', income: '7000.00', expense: '0.00' });
  });
});

describe('pilihan bulan', () => {
  it.each([
    ['Pacific/Kiritimati', '2027-01'],
    ['Pacific/Pago_Pago', '2026-12'],
  ])('bulan ini di %s adalah %s', async (timezone, month) => {
    await db.execute(sql`UPDATE users SET timezone = ${timezone} WHERE user_id = ${budi.userId}`);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T12:00:00Z') });
    expect((await report()).data.month).toBe(month);
  });

  it.each(['2026-13', '2026-00', '2026-1', '1999-12', 'kapan'])('menolak %s', async (month) => {
    const res = await report(month);
    expect(res.status).toBe(400);
    expect(res.code).toBe('VALIDATION_ERROR');
  });

  it.each(['2000-01', '9999-12'])('batas %s tetap dijawab', async (month) => {
    expect((await report(month)).status).toBe(200);
  });
});

it('hanya memuat data pengguna sendiri, dan perlu login', async () => {
  await earn('5000');
  const ani = await newDebtUser(app, 'ani@x.com');
  expect((await report('2026-12', ani)).data).toMatchObject({ income: '0.00', expenses: [] });
  expect((await app.inject({ url: '/api/v1/reports/monthly' })).statusCode).toBe(401);
});
