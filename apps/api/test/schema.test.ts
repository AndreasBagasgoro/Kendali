import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/database/client';
import {
  AuthTable,
  accountsTable,
  budgetsTable,
  categoriesTable,
  habitLogsTable,
  habitsTable,
  recurringTransactionsTable,
  transactionsTable,
  usersTable,
} from '../src/core/database/schema';
import { resetDb } from './db';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

async function createUser(email = 'budi@x.com') {
  const [user] = await db
    .insert(usersTable)
    .values({ email, name: 'Budi', avatarUrl: '' })
    .returning();
  return user.userId;
}

/** Kode error Postgres dari sebuah kueri, atau undefined bila berhasil. */
async function pgErrorCode(query: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await query;
    return undefined;
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    return e.cause?.code ?? e.code;
  }
}

beforeEach(() => resetDb());

describe('metode login', () => {
  it('menyimpan email provider sampai 255 karakter', async () => {
    const emailAtProvider = `${'a'.repeat(249)}@x.com`;
    const userId = await createUser();
    const [auth] = await db
      .insert(AuthTable)
      .values({ userId, provider: 'google', providerUserId: '1', emailAtProvider })
      .returning();
    expect(auth.emailAtProvider).toBe(emailAtProvider);
  });

  it('mendukung provider apple', async () => {
    const userId = await createUser();
    const query = db.insert(AuthTable).values({ userId, provider: 'apple', providerUserId: '1' });
    expect(await pgErrorCode(query)).toBeUndefined();
  });

  it('menolak satu akun Google untuk dua pengguna', async () => {
    const [a, b] = [await createUser('a@x.com'), await createUser('b@x.com')];
    await db.insert(AuthTable).values({ userId: a, provider: 'google', providerUserId: '1' });
    const query = db.insert(AuthTable).values({ userId: b, provider: 'google', providerUserId: '1' });
    expect(await pgErrorCode(query)).toBe(UNIQUE_VIOLATION);
  });

  it('menolak dua password untuk satu pengguna', async () => {
    const userId = await createUser();
    await db.insert(AuthTable).values({ userId, provider: 'password' });
    const query = db.insert(AuthTable).values({ userId, provider: 'password' });
    expect(await pgErrorCode(query)).toBe(UNIQUE_VIOLATION);
  });
});

it('menolak dua log habit pada tanggal yang sama', async () => {
  const userId = await createUser();
  const [habit] = await db
    .insert(habitsTable)
    .values({ userId, name: 'Olahraga', frequencyType: 'daily' })
    .returning();
  const log = { userId, habitId: habit.habitId, logDate: '2026-12-27', status: 'done' as const };
  await db.insert(habitLogsTable).values(log);
  expect(await pgErrorCode(db.insert(habitLogsTable).values(log))).toBe(UNIQUE_VIOLATION);
});

it('menolak dua anggaran untuk kategori dan periode yang sama', async () => {
  const userId = await createUser();
  const [category] = await db
    .insert(categoriesTable)
    .values({ userId, name: 'Makan', type: 'expense' })
    .returning();
  const budget = {
    userId,
    categoryId: category.categoryId,
    amountLimit: '1000000',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-31',
  };
  await db.insert(budgetsTable).values(budget);
  expect(await pgErrorCode(db.insert(budgetsTable).values(budget))).toBe(UNIQUE_VIOLATION);
});

it('menolak data milik pengguna yang tidak ada', async () => {
  const query = db
    .insert(accountsTable)
    .values({ userId: crypto.randomUUID(), name: 'BCA', type: 'bank' });
  expect(await pgErrorCode(query)).toBe(FOREIGN_KEY_VIOLATION);
});

it('menghapus pengguna ikut menghapus semua datanya', async () => {
  const userId = await createUser();
  await db.insert(AuthTable).values({ userId, provider: 'password' });
  const [account] = await db
    .insert(accountsTable)
    .values({ userId, name: 'BCA', type: 'bank' })
    .returning();
  await db.insert(transactionsTable).values({
    userId,
    accountId: account.accountId,
    type: 'expense',
    amount: '25000',
    txDate: '2026-12-27',
  });

  await db.delete(usersTable).where(eq(usersTable.userId, userId));

  expect(await db.$count(AuthTable)).toBe(0);
  expect(await db.$count(accountsTable)).toBe(0);
  expect(await db.$count(transactionsTable)).toBe(0);
});

it('transaksi berulang tersimpan dan aktif secara bawaan', async () => {
  const userId = await createUser();
  const [account] = await db
    .insert(accountsTable)
    .values({ userId, name: 'BCA', type: 'bank' })
    .returning();
  const [recurring] = await db
    .insert(recurringTransactionsTable)
    .values({
      userId,
      accountId: account.accountId,
      amount: '54000',
      type: 'expense',
      frequency: 'monthly',
      nextRunAt: new Date('2027-01-05T00:00:00Z'),
    })
    .returning();
  expect(recurring).toMatchObject({ amount: '54000.00', isActive: true });
});
