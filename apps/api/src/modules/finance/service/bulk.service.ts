import type { BulkTransactionInput } from '@kendali/shared-schema';
import type { DbExecutor } from '../../../core/database/client';
import { AppError } from '../../../core/errors/app-error';
import * as repo from '../repository/transaction.repository';
import { balanceTransaction, lockAccounts } from './account.service';
import { lockCategory } from './category.service';
import { accountIdsOf, changeBalances, linked } from './transaction.service';

/** Mengunci semua yang dipilih; satu saja hilang atau tertaut berarti tidak ada yang berubah. */
async function lockSelected(userId: string, transactionIds: string[], tx: DbExecutor): Promise<repo.Transaction[]> {
  const rows = await repo.lockTransactions(userId, transactionIds, tx);
  const found = new Set(rows.map((row) => row.transactionId));
  if (!transactionIds.every((id) => found.has(id))) {
    throw new AppError(404, 'BULK_CHANGED', 'Sebagian transaksi sudah tidak ada. Muat ulang, lalu pilih lagi');
  }
  if (rows.some((row) => row.debtId || row.splitBillId)) throw linked();
  return rows;
}

/** Berhasil semua atau tidak sama sekali. Transfer dihitung sebagai satu transaksi. */
export async function changeTransactions(userId: string, input: BulkTransactionInput): Promise<number> {
  const ids = [...new Set(input.transactionIds)];

  return balanceTransaction(async (tx) => {
    if (input.action === 'category') {
      const { type } = await lockCategory(userId, input.categoryId, tx);
      const rows = await lockSelected(userId, ids, tx);
      if (rows.some((row) => row.type !== type)) {
        const kind = type === 'income' ? 'pemasukan' : 'pengeluaran';
        throw new AppError(400, 'BULK_TYPE_MISMATCH', `Kategori ini hanya untuk ${kind}`);
      }
      await repo.setCategory(ids, input.categoryId, tx);
      return rows.length;
    }

    const rows = await lockSelected(userId, ids, tx);
    await lockAccounts(userId, accountIdsOf(rows), tx);
    await repo.deleteTransactions(rows.map((row) => row.transactionId), tx);
    await changeBalances(rows, [], tx);
    return new Set(rows.map((row) => row.transferPairId ?? row.transactionId)).size;
  });
}
