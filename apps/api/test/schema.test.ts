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

describe('keuangan inti', () => {
  const CHECK_VIOLATION = '23514';

  async function createAccount(userId: string) {
    const [account] = await db
      .insert(accountsTable)
      .values({ userId, name: 'BCA', type: 'bank' })
      .returning();
    return account.accountId;
  }

  async function expenseOf(userId: string) {
    return {
      userId,
      accountId: await createAccount(userId),
      type: 'expense' as const,
      amount: '25000',
      txDate: '2026-12-30',
    };
  }

  it.each(['0', '-1'])('menolak nominal %s', async (amount) => {
    const expense = await expenseOf(await createUser());
    const query = db.insert(transactionsTable).values({ ...expense, amount });
    expect(await pgErrorCode(query)).toBe(CHECK_VIOLATION);
  });

  it('menolak biaya admin negatif', async () => {
    const expense = await expenseOf(await createUser());
    const query = db.insert(transactionsTable).values({ ...expense, feeAmount: '-1' });
    expect(await pgErrorCode(query)).toBe(CHECK_VIOLATION);
  });

  it('mendukung baris penyesuaian saldo', async () => {
    const expense = await expenseOf(await createUser());
    const query = db.insert(transactionsTable).values([
      { ...expense, type: 'adjustment_in' },
      { ...expense, type: 'adjustment_out' },
    ]);
    expect(await pgErrorCode(query)).toBeUndefined();
  });

  it('clientRequestId unik per pengguna, dan boleh kosong berkali-kali', async () => {
    const [a, b] = [await expenseOf(await createUser('a@x.com')), await expenseOf(await createUser('b@x.com'))];
    const clientRequestId = crypto.randomUUID();
    await db.insert(transactionsTable).values([a, a, { ...a, clientRequestId }, { ...b, clientRequestId }]);
    const query = db.insert(transactionsTable).values({ ...a, clientRequestId });
    expect(await pgErrorCode(query)).toBe(UNIQUE_VIOLATION);
  });

  it('nama kategori unik per pengguna dan jenis, tanpa membedakan huruf besar', async () => {
    const [a, b] = [await createUser('a@x.com'), await createUser('b@x.com')];
    await db.insert(categoriesTable).values([
      { userId: a, name: 'Lainnya', type: 'expense' },
      { userId: a, name: 'Lainnya', type: 'income' },
      { userId: b, name: 'Lainnya', type: 'expense' },
    ]);
    const query = db.insert(categoriesTable).values({ userId: a, name: 'lainnya', type: 'expense' });
    expect(await pgErrorCode(query)).toBe(UNIQUE_VIOLATION);
  });

  it('updated_at berubah setiap kali data diubah', async () => {
    const userId = await createUser();
    const expense = await expenseOf(userId);
    const old = new Date('2020-01-01T00:00:00Z');
    const [category] = await db
      .insert(categoriesTable)
      .values({ userId, name: 'Makan', type: 'expense', updatedAt: old })
      .returning();
    await db.insert(transactionsTable).values({ ...expense, updatedAt: old });
    await db.update(usersTable).set({ updatedAt: old });
    await db.update(accountsTable).set({ updatedAt: old });

    const updated = [
      await db.update(usersTable).set({ name: 'Budi S' }).returning(),
      await db.update(accountsTable).set({ name: 'Mandiri' }).returning(),
      await db.update(categoriesTable).set({ name: 'Jajan' }).where(eq(categoriesTable.categoryId, category.categoryId)).returning(),
      await db.update(transactionsTable).set({ note: 'kopi' }).returning(),
    ];
    for (const [row] of updated) expect(row.updatedAt.getTime()).toBeGreaterThan(old.getTime());
  });
});
