import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { accountsTable } from '../schema/account.schema';

export type Account = typeof accountsTable.$inferSelect;
type NewAccount = typeof accountsTable.$inferInsert;

const ownedBy = (userId: string, accountId: string) =>
  and(eq(accountsTable.userId, userId), eq(accountsTable.accountId, accountId));

export async function findAccounts(userId: string) {
  return db
    .select()
    .from(accountsTable)
    .where(eq(accountsTable.userId, userId))
    .orderBy(asc(accountsTable.isArchived), asc(accountsTable.createdAt), asc(accountsTable.accountId));
}

export async function hasAccounts(userId: string, executor: DbExecutor = db): Promise<boolean> {
  const [account] = await executor
    .select({ accountId: accountsTable.accountId })
    .from(accountsTable)
    .where(eq(accountsTable.userId, userId))
    .limit(1);
  return account !== undefined;
}

export async function createAccount(data: NewAccount, executor: DbExecutor = db): Promise<Account> {
  const [account] = await executor.insert(accountsTable).values(data).returning();
  return account;
}

export async function updateAccount(
  userId: string,
  accountId: string,
  data: Partial<Pick<Account, 'name' | 'type' | 'isArchived'>>,
): Promise<Account | null> {
  const [account] = await db
    .update(accountsTable)
    .set(data)
    .where(ownedBy(userId, accountId))
    .returning();
  return account ?? null;
}

export async function deleteAccount(userId: string, accountId: string): Promise<boolean> {
  const deleted = await db
    .delete(accountsTable)
    .where(ownedBy(userId, accountId))
    .returning({ accountId: accountsTable.accountId });
  return deleted.length > 0;
}

/**
 * Mengunci akun sampai transaksi database selesai. Selalu berurutan menurut ID,
 * supaya dua transfer berlawanan arah tidak saling menunggu.
 */
export async function lockAccounts(userId: string, accountIds: string[], tx: DbExecutor): Promise<Account[]> {
  return tx
    .select()
    .from(accountsTable)
    .where(and(eq(accountsTable.userId, userId), inArray(accountsTable.accountId, accountIds)))
    .orderBy(asc(accountsTable.accountId))
    .for('update');
}

/** Selisih menuju saldo sebenarnya, dihitung oleh PostgreSQL supaya tidak dibulatkan. */
export async function balanceDifference(accountId: string, actualBalance: string, tx: DbExecutor) {
  const [row] = await tx
    .select({ difference: sql<string>`${actualBalance}::numeric - ${accountsTable.currentBalance}` })
    .from(accountsTable)
    .where(eq(accountsTable.accountId, accountId));
  return row.difference;
}

/**
 * Menambahkan semua `deltas` ke saldo sekaligus; nilai negatif berarti mengurangi.
 * Dijumlahkan oleh PostgreSQL supaya tidak dibulatkan. Akunnya harus sudah dikunci.
 */
export async function applyToBalance(accountId: string, deltas: string[], tx: DbExecutor): Promise<Account> {
  const total = deltas.map((delta) => sql` + ${delta}::numeric`);
  const [account] = await tx
    .update(accountsTable)
    .set({ currentBalance: sql`${accountsTable.currentBalance}${sql.join(total)}` })
    .where(eq(accountsTable.accountId, accountId))
    .returning();
  return account;
}
