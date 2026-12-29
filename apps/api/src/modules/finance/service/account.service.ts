import type { CreateAccountInput, UpdateAccountInput } from '@kendali/shared-schema';
import { db, type DbExecutor } from '../../../core/database/client';
import { isForeignKeyViolation, isNumericOverflow } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';
import { dateIn } from '../../../core/time/date-in';
import { isUuid } from '../../../core/validation/is-uuid';
import { lockUserProfile } from '../../users';
import * as repo from '../repository/account.repository';
import { insertTransactions } from '../repository/transaction.repository';

const notFound = () => new AppError(404, 'ACCOUNT_NOT_FOUND', 'Akun tidak ditemukan');

/** Mengunci akun milik pengguna; satu saja tidak ditemukan berarti gagal. */
export async function lockAccounts(userId: string, accountIds: string[], tx: DbExecutor) {
  const ids = [...new Set(accountIds)];
  const accounts = await repo.lockAccounts(userId, ids, tx);
  if (accounts.length !== ids.length) throw notFound();
  return new Map(accounts.map((account) => [account.accountId, account]));
}

export function assertActive(account: repo.Account) {
  if (account.isArchived) {
    throw new AppError(409, 'ACCOUNT_ARCHIVED', `Akun ${account.name} sudah diarsipkan`);
  }
}

/** Menjalankan perubahan saldo sebagai satu kesatuan: semuanya tersimpan atau tidak sama sekali. */
export async function balanceTransaction<T>(run: (tx: DbExecutor) => Promise<T>): Promise<T> {
  try {
    return await db.transaction(run);
  } catch (error) {
    if (isNumericOverflow(error)) {
      throw new AppError(400, 'AMOUNT_TOO_LARGE', 'Nominal terlalu besar untuk saldo akun ini');
    }
    throw error;
  }
}

export const hasAccounts = repo.hasAccounts;
export const getAccounts = (userId: string) => repo.findAccounts(userId);

export async function createAccount(userId: string, input: CreateAccountInput) {
  return db.transaction(async (tx) => {
    // Profil dikunci supaya mata uangnya tidak berganti di tengah pembuatan akun.
    const { currency } = await lockUserProfile(userId, 'share', tx);
    return repo.createAccount({ ...input, userId, currency, currentBalance: input.initialBalance }, tx);
  });
}

export async function updateAccount(userId: string, accountId: string, input: UpdateAccountInput) {
  const account = isUuid(accountId) ? await repo.updateAccount(userId, accountId, input) : null;
  if (!account) throw notFound();
  return account;
}

/** Hanya akun yang belum pernah dipakai. Database yang memastikan tidak ada riwayat yang merujuknya. */
export async function deleteAccount(userId: string, accountId: string): Promise<void> {
  try {
    if (isUuid(accountId) && (await repo.deleteAccount(userId, accountId))) return;
  } catch (error) {
    if (!isForeignKeyViolation(error)) throw error;
    throw new AppError(409, 'ACCOUNT_IN_USE', 'Akun ini sudah punya riwayat. Arsipkan saja supaya riwayatnya tetap ada');
  }
  throw notFound();
}

/** Menyamakan saldo dengan keadaan sebenarnya dan mencatat selisihnya di riwayat. */
export async function adjustBalance(userId: string, accountId: string, actualBalance: string) {
  if (!isUuid(accountId)) throw notFound();
  return balanceTransaction(async (tx) => {
    const { timezone } = await lockUserProfile(userId, 'share', tx);
    const [account] = (await lockAccounts(userId, [accountId], tx)).values();
    assertActive(account);

    const difference = await repo.balanceDifference(account.accountId, actualBalance, tx);
    if (!/[1-9]/.test(difference)) return account;

    const isDecrease = difference.startsWith('-');
    await insertTransactions(
      [
        {
          userId,
          accountId: account.accountId,
          type: isDecrease ? 'adjustment_out' : 'adjustment_in',
          amount: isDecrease ? difference.slice(1) : difference,
          txDate: dateIn(timezone),
        },
      ],
      tx,
    );
    return repo.applyToBalance(account.accountId, [difference], tx);
  });
}
