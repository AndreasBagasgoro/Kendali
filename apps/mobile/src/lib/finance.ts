import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AccountType,
  AdjustBalanceInput,
  CategoryIcon,
  CreateAccountInput,
  TransactionInput,
  UpdateAccountInput,
} from '@kendali/shared-schema';
import { api, ApiError } from './api';
import { subtractMoney } from './money';
import { queryClient } from './query-client';

export interface Account {
  accountId: string;
  name: string;
  type: AccountType;
  currentBalance: string;
  isArchived: boolean;
}

export interface Category {
  categoryId: string;
  name: string;
  type: 'income' | 'expense';
  icon: CategoryIcon | null;
}

export interface Transaction {
  transactionId: string;
  type: 'income' | 'expense' | 'transfer_out' | 'transfer_in' | 'adjustment_in' | 'adjustment_out';
  accountId: string;
  /** Akun lawan, hanya untuk transfer. */
  counterpartAccountId: string | null;
  categoryId: string | null;
  amount: string;
  feeAmount: string;
  note: string | null;
  txDate: string;
}

export interface TransactionFilter {
  accountId?: string;
  limit?: number;
}

export const getAccounts = () => api<Account[]>('/accounts');
export const getCategories = () => api<Category[]>('/categories');

export const getTransactions = (filter: TransactionFilter) => {
  const query = Object.entries(filter).map(([name, value]) => `${name}=${encodeURIComponent(value)}`);
  return api<{ items: Transaction[]; nextCursor: string | null }>(`/transactions?${query.join('&')}`);
};

export const getSummary = (from: string, to: string) =>
  api<{ income: string; expense: string }>(`/transactions/summary?from=${from}&to=${to}`);

/** Semua data uang memakai awalan kunci ini, karena satu perubahan bisa memengaruhi semuanya. */
export const FINANCE = 'finance';

export const refreshFinance = () => queryClient.invalidateQueries({ queryKey: [FINANCE] });

/** Menampilkan akun yang baru disimpan tanpa menunggu daftar dimuat ulang. */
async function saveAccount(request: Promise<Account>): Promise<void> {
  const saved = await request;
  queryClient.setQueryData<Account[]>([FINANCE, 'accounts'], (accounts) => {
    if (!accounts) return undefined;
    const isKnown = accounts.some(({ accountId }) => accountId === saved.accountId);
    return isKnown
      ? accounts.map((account) => (account.accountId === saved.accountId ? saved : account))
      : [...accounts, saved];
  });
  void refreshFinance();
}

export const createAccount = (input: CreateAccountInput) =>
  saveAccount(api('/accounts', { method: 'POST', body: input }));

export const updateAccount = (accountId: string, input: UpdateAccountInput) =>
  saveAccount(api(`/accounts/${accountId}`, { method: 'PATCH', body: input }));

export const adjustBalance = (accountId: string, input: AdjustBalanceInput) =>
  saveAccount(api(`/accounts/${accountId}/adjust`, { method: 'POST', body: input }));

export const deleteAccount = (accountId: string) =>
  api(`/accounts/${accountId}`, { method: 'DELETE' });

export const getTransaction = (transactionId: string) => api<Transaction>(`/transactions/${transactionId}`);

const isSameMoney = (one: string, other: string) => subtractMoney(one, other) === '0.00';

/** Apakah transaksi yang tersimpan sama dengan isian pengguna. */
function isSaved(saved: Transaction, input: TransactionInput): boolean {
  const target =
    input.type === 'transfer'
      ? { type: 'transfer_out', category: null, to: input.toAccountId, fee: input.feeAmount }
      : { type: input.type, category: input.categoryId, to: null, fee: '0' };
  return (
    saved.type === target.type &&
    saved.categoryId === target.category &&
    saved.counterpartAccountId === target.to &&
    saved.accountId === input.accountId &&
    saved.txDate === input.txDate &&
    saved.note === input.note &&
    isSameMoney(saved.feeAmount, target.fee) &&
    isSameMoney(saved.amount, input.amount)
  );
}

/** Kode acak berbentuk UUID v4. Hanya penanda kiriman ulang, bukan rahasia. */
export const newRequestId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (letter) => {
    const random = Math.floor(Math.random() * 16);
    return (letter === 'x' ? random : (random % 4) + 8).toString(16);
  });

/** Aman diulang dengan `clientRequestId` yang sama: transaksinya tetap satu. */
export async function createTransaction(input: TransactionInput, clientRequestId: string): Promise<void> {
  const send = () => api<Transaction>('/transactions', { method: 'POST', body: { ...input, clientRequestId } });
  const saved = await send();
  if (!isSaved(saved, input)) {
    // Kiriman sebelumnya ternyata tersimpan, tetapi isiannya sudah diubah sejak itu.
    await deleteTransaction(saved.transactionId);
    await send();
  }
  await rememberAccount(input.accountId);
  void refreshFinance();
}

export async function updateTransaction(transactionId: string, input: TransactionInput): Promise<void> {
  await api(`/transactions/${transactionId}`, { method: 'PUT', body: input });
  void refreshFinance();
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  try {
    await api(`/transactions/${transactionId}`, { method: 'DELETE' });
  } catch (error) {
    // Sudah terhapus, misalnya oleh percobaan sebelumnya yang balasannya tidak sampai.
    if (!(error instanceof ApiError) || error.code !== 'TRANSACTION_NOT_FOUND') throw error;
  }
  void refreshFinance();
}

const LAST_ACCOUNT = 'kendali.last-account';

/** Akun yang terakhir dipakai mencatat. Hanya kemudahan, jadi kegagalan penyimpanan diabaikan. */
export const getLastAccount = () => AsyncStorage.getItem(LAST_ACCOUNT).catch(() => null);
const rememberAccount = (accountId: string) => AsyncStorage.setItem(LAST_ACCOUNT, accountId).catch(() => undefined);
