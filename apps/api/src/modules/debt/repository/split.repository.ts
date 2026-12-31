import { and, eq, sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { transactionsTable } from '../../finance/schema/transaction.schema';
import { contactsTable } from '../schema/contact.schema';
import { splitBillsTable, splitParticipantsTable } from '../schema/split.schema';

export type SplitBill = typeof splitBillsTable.$inferSelect;
type NewSplitBill = typeof splitBillsTable.$inferInsert;

const ownedBy = (userId: string, splitBillId: string) =>
  and(eq(splitBillsTable.userId, userId), eq(splitBillsTable.splitBillId, splitBillId));

export async function findSplit(userId: string, splitBillId: string): Promise<SplitBill | null> {
  const [split] = await db.select().from(splitBillsTable).where(ownedBy(userId, splitBillId));
  return split ?? null;
}

export async function findSplitIdByRequestId(userId: string, clientRequestId: string): Promise<string | null> {
  const [split] = await db
    .select()
    .from(splitBillsTable)
    .where(and(eq(splitBillsTable.userId, userId), eq(splitBillsTable.clientRequestId, clientRequestId)));
  return split?.splitBillId ?? null;
}

/** Pengguna sendiri lebih dulu, lalu temannya urut nama. */
export async function findParticipants(splitBillId: string) {
  return db
    .select({
      contactId: splitParticipantsTable.contactId,
      name: contactsTable.name,
      amount: splitParticipantsTable.amount,
    })
    .from(splitParticipantsTable)
    .leftJoin(contactsTable, eq(contactsTable.contactId, splitParticipantsTable.contactId))
    .where(eq(splitParticipantsTable.splitBillId, splitBillId))
    .orderBy(sql`lower(${contactsTable.name}) NULLS FIRST`);
}

/** Akun yang dipakai membayar dan kategori bagian pengguna, dibaca dari transaksinya. */
export async function findSplitTransactions(splitBillId: string) {
  return db
    .select({ accountId: transactionsTable.accountId, categoryId: transactionsTable.categoryId })
    .from(transactionsTable)
    .where(eq(transactionsTable.splitBillId, splitBillId));
}

export async function lockSplit(userId: string, splitBillId: string, tx: DbExecutor): Promise<SplitBill | null> {
  const [split] = await tx.select().from(splitBillsTable).where(ownedBy(userId, splitBillId)).for('update');
  return split ?? null;
}

export async function insertSplit(data: NewSplitBill, tx: DbExecutor): Promise<string> {
  const [split] = await tx.insert(splitBillsTable).values(data).returning();
  return split.splitBillId;
}

export async function updateSplit(splitBillId: string, data: Partial<NewSplitBill>, tx: DbExecutor): Promise<void> {
  await tx.update(splitBillsTable).set(data).where(eq(splitBillsTable.splitBillId, splitBillId));
}

export async function replaceParticipants(
  userId: string,
  splitBillId: string,
  shares: { contactId: string | null; amount: string }[],
  tx: DbExecutor,
): Promise<void> {
  await tx.delete(splitParticipantsTable).where(eq(splitParticipantsTable.splitBillId, splitBillId));
  await tx.insert(splitParticipantsTable).values(shares.map((share) => ({ ...share, userId, splitBillId })));
}

/** Pesertanya ikut terhapus; utang dan transaksinya harus sudah dihapus lebih dulu. */
export async function deleteSplit(splitBillId: string, tx: DbExecutor): Promise<void> {
  await tx.delete(splitBillsTable).where(eq(splitBillsTable.splitBillId, splitBillId));
}
