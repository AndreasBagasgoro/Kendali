import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { expect } from 'vitest';
import { db } from '../src/core/database/client';
import { createNewUser } from '../src/modules/users';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** Pengguna baru beserta cara memanggil API atas namanya. */
export async function newUser(app: FastifyInstance, email = 'budi@x.com') {
  const { userId } = await createNewUser({ email, name: 'Budi' });
  // Dibuat di setiap panggilan, karena beberapa tes memajukan jam lebih dari masa berlakunya.
  const token = () => jwt.sign({ sub: userId }, process.env.JWT_SECRET!, { expiresIn: '15m' });

  async function call(method: Method, path: string, payload?: object) {
    const res = await app.inject({
      method,
      url: `/api/v1${path}`,
      headers: { authorization: `Bearer ${token()}` },
      ...(payload && { payload }),
    });
    const body = res.json();
    return {
      status: res.statusCode,
      data: body.data,
      code: body.error?.code as string | undefined,
      message: body.error?.message as string | undefined,
    };
  }

  async function account(name = 'BCA', initialBalance = '1000000') {
    const res = await call('POST', '/accounts', { name, type: 'bank', initialBalance });
    expect(res.status).toBe(201);
    return res.data.accountId as string;
  }

  async function balance(accountId: string): Promise<string> {
    const { data } = await call('GET', '/accounts');
    return data.find((item: { accountId: string }) => item.accountId === accountId).currentBalance;
  }

  return { userId, call, account, balance };
}

export type TestUser = Awaited<ReturnType<typeof newUser>>;

/** Saldo setiap akun harus sama dengan saldo awal ditambah seluruh riwayatnya. */
export async function expectBalancesMatch(userId: string) {
  const { rows } = await db.execute(sql`
    SELECT a.name, a.current_balance, a.initial_balance + coalesce(sum(
      CASE
        WHEN t.type IN ('income', 'transfer_in', 'adjustment_in', 'debt_in') THEN t.amount
        ELSE -(t.amount + t.fee_amount)
      END
    ), 0) AS expected
    FROM accounts a LEFT JOIN transactions t ON t.account_id = a.account_id
    WHERE a.user_id = ${userId}
    GROUP BY a.account_id`);
  expect(rows.filter((row) => row.current_balance !== row.expected)).toEqual([]);
}
