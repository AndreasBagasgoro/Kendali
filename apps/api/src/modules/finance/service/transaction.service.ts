import { randomUUID } from 'node:crypto';
import type { CreateTransactionInput, ListTransactionsInput, SummaryInput, TransactionInput } from '@kendali/shared-schema';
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
import { decodeCursor, encodeCursor } from './cursor';

// Urutan penguncian selalu sama: profil, kontak, kategori, split bill, utang, transaksi, lalu akun.
// Urutan yang berbeda bisa membuat dua permintaan saling menunggu.

type MoneyRow = Pick<repo.Transaction, 'accountId' | 'type' | 'amount' | 'feeAmount'>;

const notFound = () => new AppError(404, 'TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan');
export const linked = () =>
  new AppError(409, 'TRANSACTION_LINKED', 'Transaksi ini berasal dari utang-piutang atau split bill. Ubah dari sana');

const isIncoming = (type: repo.Transaction['type']) =>
  type === 'income' || type === 'transfer_in' || type === 'adjustment_in' || type === 'debt_in';

const negate = (amount: string) => (amount.startsWith('-') ? amount.slice(1) : `-${amount}`);

/** Dampak sebuah baris pada saldo akunnya. */
const effectOf = (row: MoneyRow): string[] =>
  isIncoming(row.type) ? [row.amount] : [negate(row.amount), negate(row.feeAmount)];

/** Membatalkan dampak baris `before`, lalu menerapkan dampak baris `after`. Baris tanpa akun tidak berdampak. */
export async function changeBalances(before: MoneyRow[], after: MoneyRow[], tx: DbExecutor): Promise<void> {
  const deltas = new Map<string, string[]>();
  const add = (accountId: string | null, values: string[]) => {
    if (accountId) deltas.set(accountId, [...(deltas.get(accountId) ?? []), ...values]);
  };

  for (const row of before) add(row.accountId, effectOf(row).map(negate));
  for (const row of after) add(row.accountId, effectOf(row));
  for (const [accountId, values] of deltas) await applyToBalance(accountId, values, tx);
}

export function assertNotFuture(txDate: string, timezone: string) {
  if (txDate > dateIn(timezone)) {
    throw new AppError(400, 'DATE_IN_FUTURE', 'Tanggal tidak boleh setelah hari ini');
  }
}

/** Baris yang disimpan untuk sebuah transaksi: dua untuk transfer, satu untuk yang lain. */
function rowsOf(userId: string, input: TransactionInput) {
  const { amount, txDate, note } = input;
  const common = { userId, amount, txDate, note };
  if (input.type !== 'transfer') {
    return [{ ...common, type: input.type, accountId: input.accountId, categoryId: input.categoryId }];
  }
  const { accountId, toAccountId, feeAmount } = input;
  return [
    { ...common, type: 'transfer_out' as const, accountId, toAccountId, feeAmount },
    { ...common, type: 'transfer_in' as const, accountId: toAccountId },
  ];
}

export const accountIdsOf = (rows: { accountId: string | null }[]) => rows.flatMap((row) => row.accountId ?? []);

async function lockCategoryOf(userId: string, input: TransactionInput, tx: DbExecutor): Promise<void> {
  if (input.type !== 'transfer') await lockCategoryForUse(userId, input.categoryId, input.type, tx);
}

export async function getTransaction(userId: string, transactionId: string) {
  const transaction = isUuid(transactionId) ? await repo.findTransaction(userId, transactionId) : null;
  if (!transaction) throw notFound();
  return transaction;
}

export async function getTransactions(userId: string, { cursor, ...filter }: ListTransactionsInput) {
  const { limit } = filter;
  const after = cursor ? decodeCursor(cursor) : null;
  // Satu baris lebih, untuk mengetahui apakah masih ada halaman berikutnya.
  const rows = await repo.findTransactions(userId, { ...filter, limit: limit + 1 }, after);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((row) => row.item),
    nextCursor: rows.length > limit && last ? encodeCursor({ ...last.item, createdAt: last.createdAt }) : null,
  };
}

export const getSummary = (userId: string, period: SummaryInput) => repo.summarize(userId, period);

/** Kiriman ulang dengan `clientRequestId` yang sama mengembalikan transaksi pertama. */
export async function createTransaction(userId: string, input: CreateTransactionInput) {
  const { clientRequestId } = input;
  const existing = await repo.findByRequestId(userId, clientRequestId);
  if (existing) return { transaction: existing, isNew: false };

  try {
    const transaction = await balanceTransaction(async (tx) => {
      const { timezone } = await lockUserProfile(userId, 'share', tx);
      assertNotFuture(input.txDate, timezone);
      await lockCategoryOf(userId, input, tx);

      const [first, ...others] = rowsOf(userId, input);
      const accounts = await lockAccounts(userId, accountIdsOf([first, ...others]), tx);
      accounts.forEach(assertActive);

      const transferPairId = input.type === 'transfer' ? randomUUID() : null;
      const rows = await repo.insertTransactions(
        [{ ...first, clientRequestId }, ...others].map((row) => ({ ...row, transferPairId })),
        tx,
      );
      await changeBalances([], rows, tx);
      return repo.findTransaction(userId, rows[0].transactionId, tx);
    });
    return { transaction: transaction!, isNew: true };
  } catch (error) {
    // Kiriman yang sama selesai lebih dulu.
    const winner = isUniqueViolation(error) && (await repo.findByRequestId(userId, clientRequestId));
    if (!winner) throw error;
    return { transaction: winner, isNew: false };
  }
}

export async function updateTransaction(userId: string, transactionId: string, input: TransactionInput) {
  // Jenis tidak pernah berubah, jadi cukup diperiksa sekali sebelum transaksi database dimulai.
  const { type, source } = await getTransaction(userId, transactionId);
  if (source) throw linked();
  const currentType = type === 'transfer_out' || type === 'transfer_in' ? 'transfer' : type;
  if (currentType !== input.type) {
    throw new AppError(400, 'TYPE_LOCKED', 'Jenis transaksi tidak bisa diubah. Hapus, lalu catat ulang');
  }

  return balanceTransaction(async (tx) => {
    const { timezone } = await lockUserProfile(userId, 'share', tx);
    await lockCategoryOf(userId, input, tx);
    const before = await repo.lockTransaction(userId, transactionId, tx);
    if (before.length === 0) throw notFound();
    // Tanggal lama tetap boleh disimpan, misalnya setelah pengguna pindah zona waktu.
    if (input.txDate !== before[0].txDate) assertNotFuture(input.txDate, timezone);

    const changes = rowsOf(userId, input);
    const oldIds = accountIdsOf(before);
    const accounts = await lockAccounts(userId, [...oldIds, ...accountIdsOf(changes)], tx);
    // Akun arsip hanya boleh dipakai oleh transaksi yang memang sudah ada di sana.
    accounts.forEach((account, id) => oldIds.includes(id) || assertActive(account));

    const after: repo.Transaction[] = [];
    for (const row of before) {
      const change = changes.find((item) => item.type === row.type)!;
      after.push(await repo.updateTransaction(row.transactionId, change, tx));
    }
    await changeBalances(before, after, tx);
    return (await repo.findTransaction(userId, transactionId, tx))!;
  });
}

export async function deleteTransaction(userId: string, transactionId: string): Promise<void> {
  if (!isUuid(transactionId)) throw notFound();
  await balanceTransaction(async (tx) => {
    const before = await repo.lockTransaction(userId, transactionId, tx);
    if (before.length === 0) throw notFound();
    if (before[0].debtId || before[0].splitBillId) throw linked();
    await lockAccounts(userId, accountIdsOf(before), tx);
    await repo.deleteTransactions(before.map((row) => row.transactionId), tx);
    await changeBalances(before, [], tx);
  });
}

type LinkedRow = Pick<repo.Transaction, 'type' | 'accountId' | 'amount' | 'txDate'> & { categoryId?: string };

/**
 * Mengganti semua transaksi milik sebuah utang, pembayaran, atau split bill beserta dampaknya pada saldo.
 * Tanpa `rows`, transaksinya dihapus. Asalnya harus sudah dikunci oleh pemanggil.
 */
export async function replaceLinkedTransactions(
  userId: string,
  link: repo.TransactionLink,
  rows: LinkedRow[],
  tx: DbExecutor,
): Promise<void> {
  const before = await repo.lockLinkedTransactions(userId, link, tx);
  const oldIds = accountIdsOf(before);
  const accounts = await lockAccounts(userId, [...oldIds, ...accountIdsOf(rows)], tx);
  // Akun arsip hanya boleh dipakai oleh transaksi yang memang sudah ada di sana.
  accounts.forEach((account, id) => oldIds.includes(id) || assertActive(account));

  if (before.length > 0) await repo.deleteTransactions(before.map((row) => row.transactionId), tx);
  // Waktu pencatatannya dipertahankan, supaya urutannya di riwayat tidak berubah.
  const created = before[0] && { createdAt: before[0].createdAt };
  const after =
    rows.length > 0 ? await repo.insertTransactions(rows.map((row) => ({ ...row, ...link, ...created, userId })), tx) : [];
  await changeBalances(before, after, tx);
}
