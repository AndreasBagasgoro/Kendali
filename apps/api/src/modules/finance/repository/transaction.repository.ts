import type { DbExecutor } from '../../../core/database/client';
import { transactionsTable } from '../schema/transaction.schema';

export type Transaction = typeof transactionsTable.$inferSelect;
export type NewTransaction = typeof transactionsTable.$inferInsert;

export async function insertTransactions(rows: NewTransaction[], tx: DbExecutor): Promise<Transaction[]> {
  return tx.insert(transactionsTable).values(rows).returning();
}
