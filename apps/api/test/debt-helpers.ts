import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { expect } from 'vitest';
import { db } from '../src/core/database/client';
import { expectBalancesMatch, newUser } from './finance-helpers';

/**
 * Perubahan kekayaan (saldo + piutang − utang) harus sama dengan pemasukan − pengeluaran ± penyesuaian,
 * ditambah utang lama yang dicatat tanpa mengubah saldo. Sisa utang tidak pernah negatif.
 */
async function expectNetWorthMatches(userId: string) {
  const { rows } = await db.execute(sql`
    WITH debt AS (
      SELECT CASE d.direction WHEN 'receivable' THEN 1 ELSE -1 END AS sign, d.amount,
        d.amount - coalesce((SELECT sum(p.amount) FROM debt_payments p WHERE p.debt_id = d.debt_id), 0) AS remaining,
        d.split_bill_id IS NULL AND NOT EXISTS (
          SELECT FROM transactions t WHERE t.debt_id = d.debt_id AND t.debt_payment_id IS NULL
        ) AS is_old
      FROM debts d WHERE d.user_id = ${userId}
    )
    SELECT
      (SELECT coalesce(sum(current_balance - initial_balance), 0) FROM accounts WHERE user_id = ${userId})
        + (SELECT coalesce(sum(sign * remaining), 0) FROM debt) AS actual,
      (SELECT coalesce(sum(CASE
          WHEN type IN ('income', 'adjustment_in') THEN amount
          WHEN type IN ('expense', 'adjustment_out') THEN -amount
          ELSE 0 END - fee_amount), 0) FROM transactions WHERE user_id = ${userId})
        + (SELECT coalesce(sum(sign * amount), 0) FROM debt WHERE is_old) AS expected,
      (SELECT count(*)::int FROM debt WHERE remaining < 0) AS negative`);
  expect(Number(rows[0].actual)).toBe(Number(rows[0].expected));
  expect(rows[0].negative).toBe(0);
}

export async function expectMoneyMatches(userId: string) {
  await expectBalancesMatch(userId);
  await expectNetWorthMatches(userId);
}

/** Pengguna baru dengan jalan pintas untuk utang-piutang. */
export async function newDebtUser(app: FastifyInstance, email?: string) {
  const user = await newUser(app, email);

  async function contact(name: string): Promise<string> {
    const res = await user.call('POST', '/contacts', { name });
    expect(res.status).toBe(201);
    return res.data.contactId;
  }

  async function category(name: string): Promise<string> {
    const { data } = await user.call('GET', '/categories');
    return data.find((item: { name: string }) => item.name === name).categoryId;
  }

  async function summary() {
    const { income, expense } = (await user.call('GET', '/transactions/summary')).data;
    return { income, expense };
  }

  const createDebt = (body: object, clientRequestId: string = crypto.randomUUID()) =>
    user.call('POST', '/debts', {
      direction: 'receivable',
      amount: '200000',
      txDate: '2026-12-01',
      accountId: null,
      clientRequestId,
      ...body,
    });

  return { ...user, contact, category, summary, createDebt };
}

export type DebtUser = Awaited<ReturnType<typeof newDebtUser>>;
