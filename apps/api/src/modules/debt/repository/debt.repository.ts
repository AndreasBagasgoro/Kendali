import { and, asc, desc, eq, gt, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { transactionsTable } from '../../finance/schema/transaction.schema';
import { contactsTable } from '../schema/contact.schema';
import { debtPaymentsTable, debtsTable } from '../schema/debt.schema';

export type Debt = typeof debtsTable.$inferSelect;
type NewDebt = typeof debtsTable.$inferInsert;

/** Jumlah yang sudah dibayar atau diikhlaskan untuk utang di baris luarnya; kosong bila belum ada. */
const paidOfDebt = (executor: DbExecutor) =>
  executor
    .select({ total: sql<string | null>`sum(${debtPaymentsTable.amount})`.as('total') })
    .from(debtPaymentsTable)
    .where(eq(debtPaymentsTable.debtId, debtsTable.debtId))
    .as('paid');

const remainingOf = (paid: ReturnType<typeof paidOfDebt>) =>
  sql<string>`${debtsTable.amount} - coalesce(${paid.total}, 0)`;

function selectDebts(userId: string, where: (remaining: SQL) => SQL | undefined, executor: DbExecutor) {
  const paid = paidOfDebt(executor);
  const remaining = remainingOf(paid);
  return executor
    .select({
      debtId: debtsTable.debtId,
      contactId: debtsTable.contactId,
      contactName: contactsTable.name,
      direction: debtsTable.direction,
      amount: debtsTable.amount,
      remaining,
      txDate: debtsTable.txDate,
      dueDate: debtsTable.dueDate,
      note: debtsTable.note,
      accountId: transactionsTable.accountId,
      splitBillId: debtsTable.splitBillId,
      hasPayments: sql<boolean>`${paid.total} IS NOT NULL`,
    })
    .from(debtsTable)
    .innerJoin(contactsTable, eq(contactsTable.contactId, debtsTable.contactId))
    .leftJoinLateral(paid, sql`true`)
    // Hanya pencatatan utangnya, bukan pelunasannya.
    .leftJoin(
      transactionsTable,
      and(eq(transactionsTable.debtId, debtsTable.debtId), isNull(transactionsTable.debtPaymentId)),
    )
    .where(and(eq(debtsTable.userId, userId), where(remaining)));
}

export type DebtView = Awaited<ReturnType<typeof selectDebts>>[number];

const byDueDate = [sql`${debtsTable.dueDate} ASC NULLS LAST`, desc(debtsTable.txDate), desc(debtsTable.createdAt)];

export const findOpenDebts = (userId: string) =>
  selectDebts(userId, (remaining) => gt(remaining, sql`0`), db).orderBy(...byDueDate);

/** Yang belum lunas lebih dulu, lalu yang terbaru. */
export async function findDebtsOfContact(userId: string, contactId: string): Promise<DebtView[]> {
  const debts = await selectDebts(userId, () => eq(debtsTable.contactId, contactId), db).orderBy(
    desc(debtsTable.txDate),
    desc(debtsTable.createdAt),
  );
  const isOpen = (debt: DebtView) => /[1-9]/.test(debt.remaining);
  return [...debts.filter(isOpen), ...debts.filter((debt) => !isOpen(debt))];
}

export const findDebtsOfSplit = (userId: string, splitBillId: string, executor: DbExecutor = db) =>
  selectDebts(userId, () => eq(debtsTable.splitBillId, splitBillId), executor);

export async function findDebt(userId: string, debtId: string, executor: DbExecutor = db): Promise<DebtView | null> {
  const [debt] = await selectDebts(userId, () => eq(debtsTable.debtId, debtId), executor);
  return debt ?? null;
}

export async function findDebtByRequestId(userId: string, clientRequestId: string): Promise<DebtView | null> {
  const [debt] = await selectDebts(userId, () => eq(debtsTable.clientRequestId, clientRequestId), db);
  return debt ?? null;
}

/** Total sisa setiap kontak yang punya utang. */
export async function findTotalsPerContact(userId: string, contactId?: string) {
  const paid = paidOfDebt(db);
  const sumOf = (direction: Debt['direction']) =>
    sql<string>`coalesce(sum(${remainingOf(paid)}) FILTER (WHERE ${debtsTable.direction} = ${direction}), 0.00)`;
  return db
    .select({
      contactId: debtsTable.contactId,
      receivable: sumOf('receivable'),
      payable: sumOf('payable'),
    })
    .from(debtsTable)
    .leftJoinLateral(paid, sql`true`)
    .where(and(eq(debtsTable.userId, userId), contactId ? eq(debtsTable.contactId, contactId) : undefined))
    .groupBy(debtsTable.contactId);
}

/** Mengunci utang sampai transaksi database selesai, berurutan menurut ID. */
export async function lockDebts(
  userId: string,
  by: { debtId: string } | { splitBillId: string },
  tx: DbExecutor,
): Promise<Debt[]> {
  return tx
    .select()
    .from(debtsTable)
    .where(
      and(
        eq(debtsTable.userId, userId),
        'debtId' in by ? eq(debtsTable.debtId, by.debtId) : eq(debtsTable.splitBillId, by.splitBillId),
      ),
    )
    .orderBy(asc(debtsTable.debtId))
    .for('update');
}

export async function insertDebt(data: NewDebt, tx: DbExecutor): Promise<Debt> {
  const [debt] = await tx.insert(debtsTable).values(data).returning();
  return debt;
}

export async function updateDebt(debtId: string, data: Partial<NewDebt>, tx: DbExecutor): Promise<void> {
  await tx.update(debtsTable).set(data).where(eq(debtsTable.debtId, debtId));
}

export async function deleteDebts(debtIds: string[], tx: DbExecutor): Promise<void> {
  if (debtIds.length > 0) await tx.delete(debtsTable).where(inArray(debtsTable.debtId, debtIds));
}
