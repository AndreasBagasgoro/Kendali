import { fromCents, toCents, type CreateSplitInput, type SplitInput } from '@kendali/shared-schema';
import type { DbExecutor } from '../../../core/database/client';
import { isUniqueViolation } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';
import { isUuid } from '../../../core/validation/is-uuid';
import { assertNotFuture, balanceTransaction, lockCategoryForUse, replaceLinkedTransactions } from '../../finance';
import { lockUserProfile } from '../../users';
import { deleteDebts, findDebtsOfSplit, insertDebt, lockDebts, updateDebt, type Debt } from '../repository/debt.repository';
import * as repo from '../repository/split.repository';
import { lockContacts } from './contact.service';

const notFound = () => new AppError(404, 'SPLIT_NOT_FOUND', 'Split bill tidak ditemukan');

const payerContactOf = ({ payer }: SplitInput) => ('contactId' in payer ? payer.contactId : null);
const isMine = (share: SplitInput['shares'][number]) => share.contactId === null;
const isZero = (amount: string) => toCents(amount) === BigInt(0);

/** Bagian pengguna; skema sudah memastikan ada tepat satu. */
const myShareOf = ({ shares }: SplitInput) => shares.find(isMine)!.amount;

/** Utang yang timbul: teman kepada saya, atau saya kepada teman yang membayar. */
function debtsOf(input: SplitInput): Pick<Debt, 'contactId' | 'direction' | 'amount'>[] {
  const payerId = payerContactOf(input);
  if (payerId) return [{ contactId: payerId, direction: 'payable', amount: myShareOf(input) }];
  return input.shares.flatMap(({ contactId, amount }) =>
    contactId ? [{ contactId, direction: 'receivable' as const, amount }] : [],
  );
}

/** Bagian saya menjadi pengeluaran; bagian teman yang saya talangi mengurangi saldo tanpa menjadi pengeluaran. */
function transactionsOf(input: SplitInput) {
  const { payer, txDate, total } = input;
  const categoryId = input.categoryId ?? undefined;
  const accountId = 'accountId' in payer ? payer.accountId : null;
  const mine = myShareOf(input);
  const expense = isZero(mine) ? [] : [{ type: 'expense' as const, accountId, categoryId, amount: mine, txDate }];
  if (!accountId) return expense;
  const lent = fromCents(toCents(total) - toCents(mine));
  return [...expense, { type: 'debt_out' as const, accountId, amount: lent, txDate }];
}

async function lockReferences(userId: string, input: SplitInput, tx: DbExecutor): Promise<void> {
  await lockContacts(userId, input.shares.flatMap((share) => share.contactId ?? []), tx);
  if (input.categoryId && !isZero(myShareOf(input))) {
    await lockCategoryForUse(userId, input.categoryId, 'expense', tx);
  }
}

/** Menyamakan peserta, utang, dan transaksi dengan isi split bill. Jatuh tempo yang masih berlaku dipertahankan. */
async function saveParts(userId: string, splitBillId: string, input: SplitInput, oldDebts: Debt[], tx: DbExecutor) {
  await repo.replaceParticipants(userId, splitBillId, input.shares, tx);

  const kept = new Set<string>();
  const wanted = debtsOf(input).map((debt) => {
    const old = oldDebts.find((item) => item.contactId === debt.contactId && item.direction === debt.direction);
    if (old) kept.add(old.debtId);
    return { old, data: { ...debt, txDate: input.txDate, note: input.title } };
  });
  // Dihapus lebih dulu: arah utang kepada teman yang sama bisa berganti.
  await deleteDebts(oldDebts.filter((debt) => !kept.has(debt.debtId)).map((debt) => debt.debtId), tx);
  for (const { old, data } of wanted) {
    if (old) {
      const dueDate = old.dueDate && old.dueDate >= input.txDate ? old.dueDate : null;
      await updateDebt(old.debtId, { ...data, dueDate }, tx);
    } else {
      await insertDebt({ ...data, userId, splitBillId }, tx);
    }
  }
  await replaceLinkedTransactions(userId, { splitBillId }, transactionsOf(input), tx);
}

const billOf = (input: SplitInput) => ({
  title: input.title,
  total: input.total,
  txDate: input.txDate,
  payerContactId: payerContactOf(input),
});

/** Mengunci split bill beserta utangnya; ditolak bila salah satunya sudah punya pembayaran. */
async function lockUnpaidSplit(userId: string, splitBillId: string, tx: DbExecutor) {
  const split = isUuid(splitBillId) ? await repo.lockSplit(userId, splitBillId, tx) : null;
  if (!split) throw notFound();
  const debts = await lockDebts(userId, { splitBillId }, tx);
  if ((await findDebtsOfSplit(userId, splitBillId, tx)).some((debt) => debt.hasPayments)) {
    throw new AppError(409, 'SPLIT_HAS_PAYMENTS', 'Split bill ini sudah punya pembayaran. Hapus dulu pembayarannya');
  }
  return { split, debts };
}

export async function getSplit(userId: string, splitBillId: string) {
  const split = isUuid(splitBillId) ? await repo.findSplit(userId, splitBillId) : null;
  if (!split) throw notFound();
  const [participants, debts, transactions] = await Promise.all([
    repo.findParticipants(splitBillId),
    findDebtsOfSplit(userId, splitBillId),
    repo.findSplitTransactions(splitBillId),
  ]);
  const { title, total, txDate, payerContactId } = split;
  return {
    splitBillId,
    title,
    total,
    txDate,
    categoryId: transactions.find((row) => row.categoryId)?.categoryId ?? null,
    payer: payerContactId
      ? { contactId: payerContactId }
      : { accountId: transactions.find((row) => row.accountId)!.accountId! },
    shares: participants.map((share) => {
      // Utang ditampilkan pada orang yang berutang; bila teman yang membayar, itu saya sendiri.
      const debt = payerContactId
        ? share.contactId === null && debts[0]
        : debts.find((item) => item.contactId === share.contactId);
      return { ...share, debtId: debt ? debt.debtId : null, remaining: debt ? debt.remaining : null };
    }),
    hasPayments: debts.some((debt) => debt.hasPayments),
  };
}

/** Kiriman ulang dengan `clientRequestId` yang sama mengembalikan split bill pertama. */
export async function createSplit(userId: string, input: CreateSplitInput) {
  const { clientRequestId } = input;
  const existingId = await repo.findSplitIdByRequestId(userId, clientRequestId);
  if (existingId) return { split: await getSplit(userId, existingId), isNew: false };

  let splitBillId: string;
  try {
    splitBillId = await balanceTransaction(async (tx) => {
      const { timezone } = await lockUserProfile(userId, 'share', tx);
      assertNotFuture(input.txDate, timezone);
      await lockReferences(userId, input, tx);
      const id = await repo.insertSplit({ ...billOf(input), userId, clientRequestId }, tx);
      await saveParts(userId, id, input, [], tx);
      return id;
    });
  } catch (error) {
    // Kiriman yang sama selesai lebih dulu.
    const winnerId = isUniqueViolation(error) && (await repo.findSplitIdByRequestId(userId, clientRequestId));
    if (!winnerId) throw error;
    return { split: await getSplit(userId, winnerId), isNew: false };
  }
  return { split: await getSplit(userId, splitBillId), isNew: true };
}

export async function updateSplit(userId: string, splitBillId: string, input: SplitInput) {
  await balanceTransaction(async (tx) => {
    const { timezone } = await lockUserProfile(userId, 'share', tx);
    await lockReferences(userId, input, tx);
    const { split, debts } = await lockUnpaidSplit(userId, splitBillId, tx);
    // Tanggal lama tetap boleh disimpan, misalnya setelah pengguna pindah zona waktu.
    if (input.txDate !== split.txDate) assertNotFuture(input.txDate, timezone);
    await repo.updateSplit(splitBillId, billOf(input), tx);
    await saveParts(userId, splitBillId, input, debts, tx);
  });
  return getSplit(userId, splitBillId);
}

export async function deleteSplit(userId: string, splitBillId: string): Promise<void> {
  await balanceTransaction(async (tx) => {
    const { debts } = await lockUnpaidSplit(userId, splitBillId, tx);
    await replaceLinkedTransactions(userId, { splitBillId }, [], tx);
    await deleteDebts(debts.map((debt) => debt.debtId), tx);
    await repo.deleteSplit(splitBillId, tx);
  });
}
