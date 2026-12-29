import { and, eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { transactionsTable } from '../schema/transaction.schema';

export type Transaction = typeof transactionsTable.$inferSelect;
export type NewTransaction = typeof transactionsTable.$inferInsert;

export async function insertTransactions(rows: NewTransaction[], tx: DbExecutor): Promise<Transaction[]> {
  return tx.insert(transactionsTable).values(rows).returning();
}

const ownedBy = (userId: string, transactionId: string) =>
  and(eq(transactionsTable.userId, userId), eq(transactionsTable.transactionId, transactionId));

export async function findTransaction(userId: string, transactionId: string): Promise<Transaction | null> {
  const [row] = await db.select().from(transactionsTable).where(ownedBy(userId, transactionId));
  return row ?? null;
}

export async function findByRequestId(userId: string, clientRequestId: string): Promise<Transaction | null> {
  const [row] = await db
    .select()
    .from(transactionsTable)
    .where(and(eq(transactionsTable.userId, userId), eq(transactionsTable.clientRequestId, clientRequestId)));
  return row ?? null;
}

/** Mengunci transaksi supaya tidak diubah atau dihapus permintaan lain. */
export async function lockTransaction(userId: string, transactionId: string, tx: DbExecutor): Promise<Transaction | null> {
  const [row] = await tx.select().from(transactionsTable).where(ownedBy(userId, transactionId)).for('no key update');
  return row ?? null;
}

export async function updateTransaction(
  transactionId: string,
  data: Partial<NewTransaction>,
  tx: DbExecutor,
): Promise<Transaction> {
  const [row] = await tx
    .update(transactionsTable)
    .set(data)
    .where(eq(transactionsTable.transactionId, transactionId))
    .returning();
  return row;
}

export async function deleteTransaction(transactionId: string, tx: DbExecutor): Promise<void> {
  await tx.delete(transactionsTable).where(eq(transactionsTable.transactionId, transactionId));
}

/** Memindahkan semua transaksi dari satu kategori ke kategori lain. */
export async function moveTransactions(userId: string, from: string, to: string, tx: DbExecutor): Promise<void> {
  await tx
    .update(transactionsTable)
    .set({ categoryId: to })
    .where(and(eq(transactionsTable.userId, userId), eq(transactionsTable.categoryId, from)));
}
