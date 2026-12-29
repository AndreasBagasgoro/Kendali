import { and, eq } from 'drizzle-orm';
import type { DbExecutor } from '../../../core/database/client';
import { transactionsTable } from '../schema/transaction.schema';

export type Transaction = typeof transactionsTable.$inferSelect;
export type NewTransaction = typeof transactionsTable.$inferInsert;

export async function insertTransactions(rows: NewTransaction[], tx: DbExecutor): Promise<Transaction[]> {
  return tx.insert(transactionsTable).values(rows).returning();
}

/** Memindahkan semua transaksi dari satu kategori ke kategori lain. */
export async function moveTransactions(userId: string, from: string, to: string, tx: DbExecutor): Promise<void> {
  await tx
    .update(transactionsTable)
    .set({ categoryId: to })
    .where(and(eq(transactionsTable.userId, userId), eq(transactionsTable.categoryId, from)));
}
