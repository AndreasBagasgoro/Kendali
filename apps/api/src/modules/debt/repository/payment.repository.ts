import { and, desc, eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { transactionsTable } from '../../finance/schema/transaction.schema';
import { debtPaymentsTable } from '../schema/debt.schema';

type NewPayment = typeof debtPaymentsTable.$inferInsert;

/** Pembayaran terbaru lebih dulu; akun dan kategorinya dibaca dari transaksinya. */
export async function findPayments(userId: string, debtId: string) {
  return db
    .select({
      paymentId: debtPaymentsTable.paymentId,
      kind: debtPaymentsTable.kind,
      amount: debtPaymentsTable.amount,
      txDate: debtPaymentsTable.txDate,
      accountId: transactionsTable.accountId,
      categoryId: transactionsTable.categoryId,
    })
    .from(debtPaymentsTable)
    .leftJoin(transactionsTable, eq(transactionsTable.debtPaymentId, debtPaymentsTable.paymentId))
    .where(and(eq(debtPaymentsTable.userId, userId), eq(debtPaymentsTable.debtId, debtId)))
    .orderBy(desc(debtPaymentsTable.txDate), desc(debtPaymentsTable.createdAt));
}

export async function isPaymentSent(
  userId: string,
  debtId: string,
  clientRequestId: string,
  executor: DbExecutor = db,
): Promise<boolean> {
  const rows = await executor
    .select({ paymentId: debtPaymentsTable.paymentId })
    .from(debtPaymentsTable)
    .where(
      and(
        eq(debtPaymentsTable.userId, userId),
        eq(debtPaymentsTable.debtId, debtId),
        eq(debtPaymentsTable.clientRequestId, clientRequestId),
      ),
    );
  return rows.length > 0;
}

export async function insertPayment(data: NewPayment, tx: DbExecutor): Promise<string> {
  const [payment] = await tx.insert(debtPaymentsTable).values(data).returning();
  return payment.paymentId;
}

/** Utangnya harus sudah dikunci, supaya pembayarannya tidak dihapus dua kali. */
export async function hasPayment(debtId: string, paymentId: string, tx: DbExecutor): Promise<boolean> {
  const rows = await tx
    .select({ paymentId: debtPaymentsTable.paymentId })
    .from(debtPaymentsTable)
    .where(and(eq(debtPaymentsTable.debtId, debtId), eq(debtPaymentsTable.paymentId, paymentId)));
  return rows.length > 0;
}

export async function deletePayment(paymentId: string, tx: DbExecutor): Promise<void> {
  await tx.delete(debtPaymentsTable).where(eq(debtPaymentsTable.paymentId, paymentId));
}
