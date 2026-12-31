import { toCents, type CreateDebtInput, type UpdateDebtInput } from '@kendali/shared-schema';
import type { DbExecutor } from '../../../core/database/client';
import { isUniqueViolation } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';
import { isUuid } from '../../../core/validation/is-uuid';
import { assertNotFuture, balanceTransaction, replaceLinkedTransactions } from '../../finance';
import { lockUserProfile } from '../../users';
import * as repo from '../repository/debt.repository';
import { findPayments } from '../repository/payment.repository';
import { lockContacts } from './contact.service';

const notFound = () => new AppError(404, 'DEBT_NOT_FOUND', 'Utang tidak ditemukan');
const hasPayments = () =>
  new AppError(409, 'DEBT_HAS_PAYMENTS', 'Utang ini sudah punya pembayaran. Hapus dulu pembayarannya');
const fromSplit = () => new AppError(409, 'DEBT_FROM_SPLIT', 'Utang ini berasal dari split bill. Ubah dari split bill-nya');

/** Mengunci utang dan membaca keadaan terbarunya. */
export async function lockDebt(userId: string, debtId: string, tx: DbExecutor): Promise<repo.DebtView> {
  const [locked] = isUuid(debtId) ? await repo.lockDebts(userId, { debtId }, tx) : [];
  if (!locked) throw notFound();
  return (await repo.findDebt(userId, debtId, tx))!;
}

export const getOpenDebts = (userId: string) => repo.findOpenDebts(userId);

export async function getDebt(userId: string, debtId: string) {
  const debt = isUuid(debtId) ? await repo.findDebt(userId, debtId) : null;
  if (!debt) throw notFound();
  return { ...debt, payments: await findPayments(userId, debtId) };
}

type DebtMoney = Pick<UpdateDebtInput, 'amount' | 'txDate' | 'accountId'>;

/** Tanpa akun, uangnya sudah berpindah sebelum dicatat; tidak ada transaksi yang dibuat. */
function saveTransaction(
  userId: string,
  { debtId, direction }: Pick<repo.Debt, 'debtId' | 'direction'>,
  { amount, txDate, accountId }: DebtMoney,
  tx: DbExecutor,
) {
  const type = direction === 'receivable' ? ('debt_out' as const) : ('debt_in' as const);
  const rows = accountId ? [{ type, accountId, amount, txDate }] : [];
  return replaceLinkedTransactions(userId, { debtId, debtPaymentId: null }, rows, tx);
}

/** Kiriman ulang dengan `clientRequestId` yang sama mengembalikan utang pertama. */
export async function createDebt(userId: string, { accountId, ...input }: CreateDebtInput) {
  const existing = await repo.findDebtByRequestId(userId, input.clientRequestId);
  if (existing) return { debt: existing, isNew: false };

  try {
    const debt = await balanceTransaction(async (tx) => {
      const { timezone } = await lockUserProfile(userId, 'share', tx);
      assertNotFuture(input.txDate, timezone);
      await lockContacts(userId, [input.contactId], tx);
      const created = await repo.insertDebt({ ...input, userId }, tx);
      await saveTransaction(userId, created, { ...input, accountId }, tx);
      return (await repo.findDebt(userId, created.debtId, tx))!;
    });
    return { debt, isNew: true };
  } catch (error) {
    // Kiriman yang sama selesai lebih dulu.
    const winner = isUniqueViolation(error) && (await repo.findDebtByRequestId(userId, input.clientRequestId));
    if (!winner) throw error;
    return { debt: winner, isNew: false };
  }
}

const isSameMoney = (debt: repo.DebtView, input: UpdateDebtInput) =>
  debt.contactId === input.contactId &&
  toCents(debt.amount) === toCents(input.amount) &&
  debt.txDate === input.txDate &&
  debt.accountId === input.accountId;

export async function updateDebt(userId: string, debtId: string, input: UpdateDebtInput) {
  await balanceTransaction(async (tx) => {
    const { timezone } = await lockUserProfile(userId, 'share', tx);
    await lockContacts(userId, [input.contactId], tx);
    const debt = await lockDebt(userId, debtId, tx);
    const { accountId, ...data } = input;

    if (isSameMoney(debt, input)) {
      if (debt.splitBillId && debt.note !== input.note) throw fromSplit();
      return repo.updateDebt(debtId, { note: input.note, dueDate: input.dueDate }, tx);
    }
    if (debt.splitBillId) throw fromSplit();
    if (debt.hasPayments) throw hasPayments();
    // Tanggal lama tetap boleh disimpan, misalnya setelah pengguna pindah zona waktu.
    if (input.txDate !== debt.txDate) assertNotFuture(input.txDate, timezone);
    await repo.updateDebt(debtId, data, tx);
    await saveTransaction(userId, debt, input, tx);
  });
  return getDebt(userId, debtId);
}

export async function deleteDebt(userId: string, debtId: string): Promise<void> {
  await balanceTransaction(async (tx) => {
    const debt = await lockDebt(userId, debtId, tx);
    if (debt.splitBillId) throw fromSplit();
    if (debt.hasPayments) throw hasPayments();
    await replaceLinkedTransactions(userId, { debtId, debtPaymentId: null }, [], tx);
    await repo.deleteDebts([debtId], tx);
  });
}
