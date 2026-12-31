import { toCents, toRupiah, type PaymentInput } from '@kendali/shared-schema';
import { AppError } from '../../../core/errors/app-error';
import { isUuid } from '../../../core/validation/is-uuid';
import { assertNotFuture, balanceTransaction, lockCategoryForUse, replaceLinkedTransactions } from '../../finance';
import { lockUserProfile } from '../../users';
import type { DebtView } from '../repository/debt.repository';
import * as repo from '../repository/payment.repository';
import { getDebt, lockDebt } from './debt.service';

function assertPayable({ remaining, txDate }: DebtView, input: PaymentInput) {
  if (input.txDate < txDate) {
    throw new AppError(400, 'DATE_BEFORE_DEBT', 'Tanggal tidak boleh sebelum tanggal utangnya');
  }
  const left = toCents(remaining);
  if (toCents(input.amount) > left) {
    const message =
      left === BigInt(0) ? 'Utang ini sudah lunas' : `Nominal melebihi sisa utang. Sisanya ${toRupiah(left)}`;
    throw new AppError(400, 'PAYMENT_TOO_LARGE', message);
  }
}

/** Pelunasan mengubah saldo; pengikhlasan menjadi pengeluaran atau pemasukan tanpa akun. */
function transactionOf(direction: DebtView['direction'], input: PaymentInput) {
  const { amount, txDate } = input;
  const isReceivable = direction === 'receivable';
  return input.kind === 'payment'
    ? { type: isReceivable ? ('debt_in' as const) : ('debt_out' as const), accountId: input.accountId, amount, txDate }
    : { type: forgivenType(direction), accountId: null, categoryId: input.categoryId, amount, txDate };
}

const forgivenType = (direction: DebtView['direction']) =>
  direction === 'receivable' ? ('expense' as const) : ('income' as const);

/** Kiriman ulang dengan `clientRequestId` yang sama tidak dicatat dua kali. */
export async function addPayment(userId: string, debtId: string, input: PaymentInput) {
  // Arah utang tidak pernah berubah, jadi cukup dibaca sebelum transaksi database dimulai.
  const { direction } = await getDebt(userId, debtId);
  const { clientRequestId, kind, amount, txDate } = input;

  const isNew = await balanceTransaction(async (tx) => {
    const { timezone } = await lockUserProfile(userId, 'share', tx);
    if (input.kind === 'forgiven') await lockCategoryForUse(userId, input.categoryId, forgivenType(direction), tx);
    const debt = await lockDebt(userId, debtId, tx);
    // Diperiksa setelah utangnya terkunci: kiriman pertama mungkin baru saja melunasinya.
    if (await repo.isPaymentSent(userId, debtId, clientRequestId, tx)) return false;

    assertNotFuture(txDate, timezone);
    assertPayable(debt, input);
    const debtPaymentId = await repo.insertPayment({ userId, debtId, kind, amount, txDate, clientRequestId }, tx);
    await replaceLinkedTransactions(userId, { debtId, debtPaymentId }, [transactionOf(direction, input)], tx);
    return true;
  });
  return { debt: await getDebt(userId, debtId), isNew };
}

export async function deletePayment(userId: string, debtId: string, paymentId: string) {
  await balanceTransaction(async (tx) => {
    await lockDebt(userId, debtId, tx);
    if (!isUuid(paymentId) || !(await repo.hasPayment(debtId, paymentId, tx))) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Pembayaran tidak ditemukan');
    }
    await replaceLinkedTransactions(userId, { debtId, debtPaymentId: paymentId }, [], tx);
    await repo.deletePayment(paymentId, tx);
  });
  return getDebt(userId, debtId);
}
