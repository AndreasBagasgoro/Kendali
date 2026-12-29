import type { CreateTransactionInput, TransactionInput } from '@kendali/shared-schema';
import type { DbExecutor } from '../../../core/database/client';
import { isUniqueViolation } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';
import { dateIn } from '../../../core/time/date-in';
import { isUuid } from '../../../core/validation/is-uuid';
import { lockUserProfile } from '../../users';
import { applyToBalance } from '../repository/account.repository';
import * as repo from '../repository/transaction.repository';
import { assertActive, balanceTransaction, lockAccounts } from './account.service';
import { lockCategoryForUse } from './category.service';

// Urutan penguncian selalu sama: profil, kategori, transaksi, lalu akun.
// Urutan yang berbeda bisa membuat dua permintaan saling menunggu.

type MoneyRow = Pick<repo.Transaction, 'accountId' | 'type' | 'amount' | 'feeAmount'>;

const notFound = () => new AppError(404, 'TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan');

const isIncoming = (type: repo.Transaction['type']) =>
  type === 'income' || type === 'transfer_in' || type === 'adjustment_in';

const negate = (amount: string) => (amount.startsWith('-') ? amount.slice(1) : `-${amount}`);

/** Dampak sebuah baris pada saldo akunnya. */
const effectOf = (row: MoneyRow): string[] =>
  isIncoming(row.type) ? [row.amount] : [negate(row.amount), negate(row.feeAmount)];

/** Membatalkan dampak baris `before`, lalu menerapkan dampak baris `after`. */
async function changeBalances(before: MoneyRow[], after: MoneyRow[], tx: DbExecutor): Promise<void> {
  const deltas = new Map<string, string[]>();
  const add = (accountId: string, values: string[]) =>
    deltas.set(accountId, [...(deltas.get(accountId) ?? []), ...values]);

  for (const row of before) add(row.accountId, effectOf(row).map(negate));
  for (const row of after) add(row.accountId, effectOf(row));
  for (const [accountId, values] of deltas) await applyToBalance(accountId, values, tx);
}

function assertNotFuture(txDate: string, timezone: string) {
  if (txDate > dateIn(timezone)) {
    throw new AppError(400, 'DATE_IN_FUTURE', 'Tanggal tidak boleh setelah hari ini');
  }
}

function assertSupported(input: TransactionInput): asserts input is Exclude<TransactionInput, { type: 'transfer' }> {
  if (input.type === 'transfer') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Transfer belum tersedia');
  }
}

export async function getTransaction(userId: string, transactionId: string) {
  const transaction = isUuid(transactionId) ? await repo.findTransaction(userId, transactionId) : null;
  if (!transaction) throw notFound();
  return transaction;
}

/** Kiriman ulang dengan `clientRequestId` yang sama mengembalikan transaksi pertama. */
export async function createTransaction(userId: string, input: CreateTransactionInput) {
  const existing = await repo.findByRequestId(userId, input.clientRequestId);
  if (existing) return { transaction: existing, isNew: false };
  assertSupported(input);

  try {
    const transaction = await balanceTransaction(async (tx) => {
      const { timezone } = await lockUserProfile(userId, 'share', tx);
      assertNotFuture(input.txDate, timezone);
      await lockCategoryForUse(userId, input.categoryId, input.type, tx);
      const accounts = await lockAccounts(userId, [input.accountId], tx);
      accounts.forEach(assertActive);

      const rows = await repo.insertTransactions([{ ...input, userId }], tx);
      await changeBalances([], rows, tx);
      return rows[0];
    });
    return { transaction, isNew: true };
  } catch (error) {
    // Kiriman yang sama selesai lebih dulu.
    const winner = isUniqueViolation(error) && (await repo.findByRequestId(userId, input.clientRequestId));
    if (!winner) throw error;
    return { transaction: winner, isNew: false };
  }
}

export async function updateTransaction(userId: string, transactionId: string, input: TransactionInput) {
  // Jenis tidak pernah berubah, jadi cukup diperiksa sekali sebelum transaksi database dimulai.
  const { type } = await getTransaction(userId, transactionId);
  if (type !== input.type) {
    throw new AppError(400, 'TYPE_LOCKED', 'Jenis transaksi tidak bisa diubah. Hapus, lalu catat ulang');
  }
  assertSupported(input);

  return balanceTransaction(async (tx) => {
    const { timezone } = await lockUserProfile(userId, 'share', tx);
    await lockCategoryForUse(userId, input.categoryId, input.type, tx);
    const before = await repo.lockTransaction(userId, transactionId, tx);
    if (!before) throw notFound();
    // Tanggal lama tetap boleh disimpan, misalnya setelah pengguna pindah zona waktu.
    if (input.txDate !== before.txDate) assertNotFuture(input.txDate, timezone);

    const accounts = await lockAccounts(userId, [before.accountId, input.accountId], tx);
    // Akun arsip hanya boleh dipakai oleh transaksi yang memang sudah ada di sana.
    if (input.accountId !== before.accountId) assertActive(accounts.get(input.accountId)!);

    const after = await repo.updateTransaction(transactionId, input, tx);
    await changeBalances([before], [after], tx);
    return after;
  });
}

export async function deleteTransaction(userId: string, transactionId: string): Promise<void> {
  if (!isUuid(transactionId)) throw notFound();
  await balanceTransaction(async (tx) => {
    const before = await repo.lockTransaction(userId, transactionId, tx);
    if (!before) throw notFound();
    await lockAccounts(userId, [before.accountId], tx);
    await repo.deleteTransaction(transactionId, tx);
    await changeBalances([before], [], tx);
  });
}
