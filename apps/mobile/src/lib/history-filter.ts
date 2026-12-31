import { monthRange, shiftMonth, shortDate } from './date';
import type { Account, Category, TransactionFilter } from './finance';

export type Period = 'all' | 'thisMonth' | 'lastMonth' | 'custom';

/** Pilihan pengguna di lembar filter riwayat. Teks kosong berarti semua. */
export interface HistoryFilter {
  period: Period;
  /** Hanya dipakai bila `period` adalah `custom`. */
  from: string;
  to: string;
  type: '' | NonNullable<TransactionFilter['type']>;
  accountId: string;
  categoryId: string;
}

export const periods: { value: Period; label: string }[] = [
  { value: 'all', label: 'Kapan saja' },
  { value: 'thisMonth', label: 'Bulan ini' },
  { value: 'lastMonth', label: 'Bulan lalu' },
  { value: 'custom', label: 'Pilih tanggal' },
];

export const filterTypes: { value: HistoryFilter['type']; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'expense', label: 'Keluar' },
  { value: 'income', label: 'Masuk' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'debt', label: 'Utang-piutang' },
  { value: 'adjustment', label: 'Penyesuaian' },
];

export const noFilter = (today: string): HistoryFilter => ({
  period: 'all',
  ...monthRange(today.slice(0, 7)),
  to: today,
  type: '',
  accountId: '',
  categoryId: '',
});

function rangeOf({ period, from, to }: HistoryFilter, today: string) {
  const month = today.slice(0, 7);
  switch (period) {
    case 'all':
      return {};
    case 'thisMonth':
      return monthRange(month);
    case 'lastMonth':
      return monthRange(shiftMonth(month, -1));
    case 'custom':
      return { from, to };
  }
}

export const toQuery = (filter: HistoryFilter, today: string): TransactionFilter => ({
  ...rangeOf(filter, today),
  ...(filter.type && { type: filter.type }),
  ...(filter.accountId && { accountId: filter.accountId }),
  ...(filter.categoryId && { categoryId: filter.categoryId }),
});

/** Setiap filter yang aktif, beserta perubahan untuk menghapusnya. */
export function activeFilters(filter: HistoryFilter, today: string, accounts: Account[], categories: Category[]) {
  const { period, from, to, type, accountId, categoryId } = filter;
  const active: { label: string; without: Partial<HistoryFilter> }[] = [];
  if (period !== 'all') {
    const label =
      period === 'custom'
        ? `${shortDate(from, today)} sampai ${shortDate(to, today)}`
        : periods.find(({ value }) => value === period)!.label;
    active.push({ label, without: { period: 'all' } });
  }
  if (type) {
    active.push({ label: filterTypes.find(({ value }) => value === type)!.label, without: { type: '' } });
  }
  if (accountId) {
    const account = accounts.find((item) => item.accountId === accountId);
    active.push({ label: account?.name ?? 'Akun lain', without: { accountId: '' } });
  }
  if (categoryId) {
    const category = categories.find((item) => item.categoryId === categoryId);
    active.push({ label: category?.name ?? 'Kategori lain', without: { categoryId: '' } });
  }
  return active;
}
