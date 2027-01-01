import type { ListTransactionsInput, SummaryInput } from '@kendali/shared-schema';
import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, type DbExecutor } from '../../../core/database/client';
import { contactsTable } from '../../debt/schema/contact.schema';
import { debtsTable } from '../../debt/schema/debt.schema';
import { splitBillsTable } from '../../debt/schema/split.schema';
import { transactionsTable } from '../schema/transaction.schema';

export type Transaction = typeof transactionsTable.$inferSelect;
export type NewTransaction = typeof transactionsTable.$inferInsert;

/** Posisi transaksi terakhir di sebuah halaman; `createdAt` sampai mikrodetik. */
export interface Position {
  txDate: string;
  createdAt: string;
  transactionId: string;
}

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
  // Keperluan utang dan split bill hanya disimpan di asalnya, supaya selalu yang terbaru.
  note: sql<string | null>`coalesce(${transactionsTable.note}, ${debtsTable.note}, ${splitBillsTable.title})`,
  txDate: transactionsTable.txDate,
  contactName: contactsTable.name,
  /** Utang atau split bill yang menghasilkan transaksi ini. */
  source: sql<{ type: 'debt' | 'split'; id: string } | null>`CASE
    WHEN ${transactionsTable.debtId} IS NOT NULL THEN json_build_object('type', 'debt', 'id', ${transactionsTable.debtId})
    WHEN ${transactionsTable.splitBillId} IS NOT NULL THEN json_build_object('type', 'split', 'id', ${transactionsTable.splitBillId})
  END`,
};

const isPair = and(
  eq(pair.transferPairId, transactionsTable.transferPairId),
  ne(pair.transactionId, transactionsTable.transactionId),
);

const isDebt = eq(debtsTable.debtId, transactionsTable.debtId);
const isSplit = eq(splitBillsTable.splitBillId, transactionsTable.splitBillId);
const isContact = or(
  eq(contactsTable.contactId, debtsTable.contactId),
  eq(contactsTable.contactId, splitBillsTable.payerContactId),
);

const selectView = (executor: DbExecutor) =>
  executor
    .select(view)
    .from(transactionsTable)
    .leftJoin(pair, isPair)
    .leftJoin(debtsTable, isDebt)
    .leftJoin(splitBillsTable, isSplit)
    .leftJoin(contactsTable, isContact);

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

const typesOf: Record<NonNullable<ListTransactionsInput['type']>, Transaction['type'][]> = {
  income: ['income'],
  expense: ['expense'],
  transfer: ['transfer_out', 'transfer_in'],
  adjustment: ['adjustment_in', 'adjustment_out'],
  debt: ['debt_in', 'debt_out'],
};

const inPeriod = (userId: string, { from, to }: SummaryInput) =>
  and(
    eq(transactionsTable.userId, userId),
    from ? gte(transactionsTable.txDate, from) : undefined,
    to ? lte(transactionsTable.txDate, to) : undefined,
  );

/** Riwayat terbaru lebih dulu, dimulai setelah posisi `after`. */
export async function findTransactions(
  userId: string,
  filter: Omit<ListTransactionsInput, 'cursor'>,
  after: Position | null,
) {
  const { transactionId, txDate, createdAt } = transactionsTable;
  return db
    .select({
      item: view,
      // Tanggal JavaScript hanya sampai milidetik, sedangkan penanda halaman perlu mikrodetik.
      createdAt: sql<string>`to_char(${createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US')`,
    })
    .from(transactionsTable)
    .leftJoin(pair, isPair)
    .leftJoin(debtsTable, isDebt)
    .leftJoin(splitBillsTable, isSplit)
    .leftJoin(contactsTable, isContact)
    .where(
      and(
        inPeriod(userId, filter),
        filter.type ? inArray(transactionsTable.type, typesOf[filter.type]) : undefined,
        filter.categoryId ? eq(transactionsTable.categoryId, filter.categoryId) : undefined,
        // Tanpa filter akun, sisi masuk disembunyikan supaya transfer tampil sekali.
        filter.accountId
          ? eq(transactionsTable.accountId, filter.accountId)
          : ne(transactionsTable.type, 'transfer_in'),
        after
          ? sql`(${txDate}, ${createdAt}, ${transactionId}) < (${after.txDate}::date, ${after.createdAt}::timestamp, ${after.transactionId}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(txDate), desc(createdAt), desc(transactionId))
    .limit(filter.limit);
}

/** Transfer tidak dihitung, kecuali biaya adminnya. */
export async function summarize(userId: string, period: SummaryInput, executor: DbExecutor = db) {
  const { type, amount, feeAmount } = transactionsTable;
  const [row] = await executor
    .select({
      income: sql<string>`coalesce(sum(${amount}) filter (where ${type} = 'income'), 0.00)`,
      expense: sql<string>`coalesce(sum(${amount}) filter (where ${type} = 'expense'), 0.00) + coalesce(sum(${feeAmount}), 0.00)`,
      adjustment: sql<string>`coalesce(sum(${amount}) filter (where ${type} = 'adjustment_in'), 0.00) - coalesce(sum(${amount}) filter (where ${type} = 'adjustment_out'), 0.00)`,
    })
    .from(transactionsTable)
    .where(inPeriod(userId, period));
  return row;
}

/**
 * Mengunci transaksi supaya tidak diubah atau dihapus permintaan lain.
 * Untuk transfer, kedua barisnya dikunci berurutan menurut ID.
 */
export const lockTransaction = (userId: string, transactionId: string, tx: DbExecutor) =>
  lockTransactions(userId, [transactionId], tx);

/** Seperti `lockTransaction`, untuk beberapa transaksi sekaligus. */
export async function lockTransactions(userId: string, ids: string[], tx: DbExecutor): Promise<Transaction[]> {
  const pairId = tx
    .select({ id: transactionsTable.transferPairId })
    .from(transactionsTable)
    .where(and(eq(transactionsTable.userId, userId), inArray(transactionsTable.transactionId, ids)));
  return tx
    .select()
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.userId, userId),
        or(inArray(transactionsTable.transactionId, ids), inArray(transactionsTable.transferPairId, pairId)),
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

/** Transaksinya harus sudah dikunci oleh pemanggil. */
export async function setCategory(transactionIds: string[], categoryId: string, tx: DbExecutor): Promise<void> {
  await tx.update(transactionsTable).set({ categoryId }).where(inArray(transactionsTable.transactionId, transactionIds));
}

export async function deleteTransactions(transactionIds: string[], tx: DbExecutor): Promise<void> {
  await tx.delete(transactionsTable).where(inArray(transactionsTable.transactionId, transactionIds));
}

/** Asal sebuah transaksi. `debtPaymentId: null` berarti pencatatan utangnya, bukan pelunasannya. */
export type TransactionLink = { debtId: string; debtPaymentId: string | null } | { splitBillId: string };

const linkedTo = (userId: string, link: TransactionLink) =>
  and(
    eq(transactionsTable.userId, userId),
    'splitBillId' in link
      ? eq(transactionsTable.splitBillId, link.splitBillId)
      : and(
          eq(transactionsTable.debtId, link.debtId),
          link.debtPaymentId
            ? eq(transactionsTable.debtPaymentId, link.debtPaymentId)
            : isNull(transactionsTable.debtPaymentId),
        ),
  );

export async function lockLinkedTransactions(userId: string, link: TransactionLink, tx: DbExecutor) {
  return tx
    .select()
    .from(transactionsTable)
    .where(linkedTo(userId, link))
    .orderBy(asc(transactionsTable.transactionId))
    .for('update');
}

/** Memindahkan semua transaksi dari satu kategori ke kategori lain. */
export async function moveTransactions(userId: string, from: string, to: string, tx: DbExecutor): Promise<void> {
  await tx
    .update(transactionsTable)
    .set({ categoryId: to })
    .where(and(eq(transactionsTable.userId, userId), eq(transactionsTable.categoryId, from)));
}
