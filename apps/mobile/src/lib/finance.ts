import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AccountType,
  AdjustBalanceInput,
  CategoryIcon,
  CreateAccountInput,
  CreateCategoryInput,
  ListTransactionsInput,
  TransactionInput,
  UpdateAccountInput,
  UpdateCategoryInput,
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
  from?: string;
  to?: string;
  type?: ListTransactionsInput['type'];
  accountId?: string;
  categoryId?: string;
  cursor?: string;
  limit?: number;
}

export const getAccounts = () => api<Account[]>('/accounts');
export const getCategories = () => api<Category[]>('/categories');

export const getTransactions = (filter: TransactionFilter) => {
  const query = Object.entries(filter)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`);
  return api<{ items: Transaction[]; nextCursor: string | null }>(`/transactions?${query.join('&')}`);
};

export const getSummary = (from: string, to: string) =>
  api<{ income: string; expense: string }>(`/transactions/summary?from=${from}&to=${to}`);

/** Semua data uang memakai awalan kunci ini, karena satu perubahan bisa memengaruhi semuanya. */
export const FINANCE = 'finance';

export const refreshFinance = () => queryClient.invalidateQueries({ queryKey: [FINANCE] });

/**
 * Memuat ulang data uang setelah sebuah perubahan, juga bila gagal: server mungkin sudah
 * menyimpannya walau balasannya tidak sampai, dan pengguna bisa mengira belum tercatat.
 */
async function thenRefresh<T>(change: Promise<T>): Promise<T> {
  try {
    return await change;
  } finally {
    void refreshFinance();
  }
}

/** Menampilkan data yang baru disimpan tanpa menunggu daftarnya dimuat ulang. */
async function saveTo<K extends string, T extends Record<K, string>>(list: string, key: K, request: Promise<T>) {
  const saved = await request;
  queryClient.setQueryData<T[]>([FINANCE, list], (items) => {
    if (!items) return undefined;
    const isKnown = items.some((item) => item[key] === saved[key]);
    return isKnown ? items.map((item) => (item[key] === saved[key] ? saved : item)) : [...items, saved];
  });
}

const saveAccount = (path: string, method: 'POST' | 'PATCH', body: object) =>
  thenRefresh(saveTo('accounts', 'accountId', api<Account>(`/accounts${path}`, { method, body })));

export const createAccount = (input: CreateAccountInput) => saveAccount('', 'POST', input);

export const updateAccount = (accountId: string, input: UpdateAccountInput) =>
  saveAccount(`/${accountId}`, 'PATCH', input);

export const adjustBalance = (accountId: string, input: AdjustBalanceInput) =>
  saveAccount(`/${accountId}/adjust`, 'POST', input);

export const deleteAccount = (accountId: string) =>
  api(`/accounts/${accountId}`, { method: 'DELETE' });

const saveCategory = (path: string, method: 'POST' | 'PATCH', body: object) =>
  thenRefresh(saveTo('categories', 'categoryId', api<Category>(`/categories${path}`, { method, body })));

export const createCategory = (input: CreateCategoryInput) => saveCategory('', 'POST', input);

export const updateCategory = (categoryId: string, input: UpdateCategoryInput) =>
  saveCategory(`/${categoryId}`, 'PATCH', input);

/** `moveTo`: kategori yang menampung transaksinya. Wajib bila kategorinya masih dipakai. */
export const deleteCategory = (categoryId: string, moveTo?: string) =>
  api(`/categories/${categoryId}${moveTo ? `?moveTo=${moveTo}` : ''}`, { method: 'DELETE' });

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

async function removeTransaction(transactionId: string): Promise<void> {
  try {
    await api(`/transactions/${transactionId}`, { method: 'DELETE' });
  } catch (error) {
    // Sudah terhapus, misalnya oleh percobaan sebelumnya yang balasannya tidak sampai.
    if (!(error instanceof ApiError) || error.code !== 'TRANSACTION_NOT_FOUND') throw error;
  }
}

async function recordTransaction(input: TransactionInput, clientRequestId: string): Promise<void> {
  const send = () => api<Transaction>('/transactions', { method: 'POST', body: { ...input, clientRequestId } });
  const saved = await send();
  if (!isSaved(saved, input)) {
    // Kiriman sebelumnya ternyata tersimpan, tetapi isiannya sudah diubah sejak itu.
    await removeTransaction(saved.transactionId);
    await send();
  }
  await rememberAccount(input.accountId);
}

/** Aman diulang dengan `clientRequestId` yang sama: transaksinya tetap satu. */
export const createTransaction = (input: TransactionInput, clientRequestId: string) =>
  thenRefresh(recordTransaction(input, clientRequestId));

export const updateTransaction = (transactionId: string, input: TransactionInput) =>
  thenRefresh(api(`/transactions/${transactionId}`, { method: 'PUT', body: input }));

export const deleteTransaction = (transactionId: string) => thenRefresh(removeTransaction(transactionId));

const LAST_ACCOUNT = 'kendali.last-account';

/** Akun yang terakhir dipakai mencatat. Hanya kemudahan, jadi kegagalan penyimpanan diabaikan. */
export const getLastAccount = () => AsyncStorage.getItem(LAST_ACCOUNT).catch(() => null);
const rememberAccount = (accountId: string) => AsyncStorage.setItem(LAST_ACCOUNT, accountId).catch(() => undefined);
