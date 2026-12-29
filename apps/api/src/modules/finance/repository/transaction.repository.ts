import { and, asc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, type DbExecutor } from '../../../core/database/client';
import { transactionsTable } from '../schema/transaction.schema';

export type Transaction = typeof transactionsTable.$inferSelect;
export type NewTransaction = typeof transactionsTable.$inferInsert;

export async function insertTransactions(rows: NewTransaction[], tx: DbExecutor): Promise<Transaction[]> {
  return tx.insert(transactionsTable).values(rows).returning();
}

const ownedBy = (userId: string, transactionId: string) =>
  and(eq(transactionsTable.userId, userId), eq(transactionsTable.transactionId, transactionId));

const pair = alias(transactionsTable, 'pair');

/** Bentuk transaksi untuk pengguna. Kedua sisi transfer memuat akun lawan dan biaya admin yang sama. */
const view = {
  transactionId: transactionsTable.transactionId,
  type: transactionsTable.type,
  accountId: transactionsTable.accountId,
  counterpartAccountId: pair.accountId,
  categoryId: transactionsTable.categoryId,
  amount: transactionsTable.amount,
  feeAmount: sql<string>`greatest(${transactionsTable.feeAmount}, ${pair.feeAmount})`,
  note: transactionsTable.note,
  txDate: transactionsTable.txDate,
};

const selectView = (executor: DbExecutor) =>
  executor
    .select(view)
    .from(transactionsTable)
    .leftJoin(
      pair,
      and(
        eq(pair.transferPairId, transactionsTable.transferPairId),
        ne(pair.transactionId, transactionsTable.transactionId),
      ),
    );

export type TransactionView = Awaited<ReturnType<typeof selectView>>[number];

export async function findTransaction(
  userId: string,
  transactionId: string,
  executor: DbExecutor = db,
): Promise<TransactionView | null> {
  const [row] = await selectView(executor).where(ownedBy(userId, transactionId));
  return row ?? null;
}

export async function findByRequestId(userId: string, clientRequestId: string): Promise<TransactionView | null> {
  const [row] = await selectView(db).where(
    and(eq(transactionsTable.userId, userId), eq(transactionsTable.clientRequestId, clientRequestId)),
  );
  return row ?? null;
}

/**
 * Mengunci transaksi supaya tidak diubah atau dihapus permintaan lain.
 * Untuk transfer, kedua barisnya dikunci berurutan menurut ID.
 */
export async function lockTransaction(userId: string, transactionId: string, tx: DbExecutor): Promise<Transaction[]> {
  const pairId = tx
    .select({ id: transactionsTable.transferPairId })
    .from(transactionsTable)
    .where(ownedBy(userId, transactionId));
  return tx
    .select()
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.userId, userId),
        or(eq(transactionsTable.transactionId, transactionId), inArray(transactionsTable.transferPairId, pairId)),
      ),
    )
    .orderBy(asc(transactionsTable.transactionId))
    .for('no key update');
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

export async function deleteTransactions(transactionIds: string[], tx: DbExecutor): Promise<void> {
  await tx.delete(transactionsTable).where(inArray(transactionsTable.transactionId, transactionIds));
}

/** Memindahkan semua transaksi dari satu kategori ke kategori lain. */
export async function moveTransactions(userId: string, from: string, to: string, tx: DbExecutor): Promise<void> {
  await tx
    .update(transactionsTable)
    .set({ categoryId: to })
    .where(and(eq(transactionsTable.userId, userId), eq(transactionsTable.categoryId, from)));
}
