import type {
  AccountType,
  AdjustBalanceInput,
  CategoryIcon,
  CreateAccountInput,
  UpdateAccountInput,
} from '@kendali/shared-schema';
import { api } from './api';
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
