import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { shortDate } from '@/lib/date';
import type { Account, Category, Transaction } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import type { IconName } from './icons';
import { ItemRow } from './list';

interface RowContext {
  accounts: Account[];
  categories: Category[];
  /** Diisi di layar detail akun: nama akunnya tidak diulang dan tanggalnya ditulis. */
  today?: string;
}

const incoming: Transaction['type'][] = ['income', 'transfer_in', 'adjustment_in'];

/** Judul bawaan, ikon, dan jenis singkat dari satu transaksi. */
function lookOf(
  item: Transaction,
  { categories, today }: RowContext,
  accountName: (id: string | null) => string,
): { name: string; icon: IconName; kind: string } {
  switch (item.type) {
    case 'transfer_out':
    case 'transfer_in': {
      const direction = item.type === 'transfer_out' ? 'ke' : 'dari';
      const other = accountName(item.counterpartAccountId);
      const name = today ? `${direction === 'ke' ? 'Ke' : 'Dari'} ${other}` : `Transfer ${direction} ${other}`;
      return { name, icon: 'transfer', kind: 'Transfer' };
    }
    case 'adjustment_in':
    case 'adjustment_out':
      return { name: 'Penyesuaian saldo', icon: 'adjust', kind: '' };
    default: {
      const category = categories.find(({ categoryId }) => categoryId === item.categoryId);
      const name = category?.name ?? 'Tanpa kategori';
      return { name: item.note ?? name, icon: category?.icon ?? 'other', kind: item.note ? name : '' };
    }
  }
}

export function TransactionRow({ item, ...context }: RowContext & { item: Transaction }) {
  const router = useRouter();
  const { accounts, today } = context;
  const accountName = (id: string | null) =>
    accounts.find(({ accountId }) => accountId === id)?.name ?? 'akun lain';
  const { name, icon, kind } = lookOf(item, context, accountName);
  const isIncoming = incoming.includes(item.type);
  const hasFee = item.type === 'transfer_out' && /[1-9]/.test(item.feeAmount);
  const detail = [
    today ? kind : accountName(item.accountId),
    hasFee && `biaya ${formatMoney(item.feeAmount)}`,
    today && shortDate(item.txDate, today),
  ];
  return (
    <ItemRow
      icon={icon}
      name={name}
      detail={detail.filter(Boolean).join(', ')}
      amount={formatMoney(isIncoming ? item.amount : `-${item.amount}`).replace(/^Rp/, '+Rp')}
      isIncome={isIncoming}
      onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: item.transactionId } })}
    />
  );
}

export function TransactionList({ transactions, ...context }: RowContext & { transactions: Transaction[] }) {
  if (transactions.length === 0) {
    return (
      <Text className="font-regular text-body text-ink-soft">
        {context.today
          ? 'Belum ada transaksi di akun ini.'
          : 'Pengeluaran, pemasukan, dan transfer yang kamu catat akan muncul di sini.'}
      </Text>
    );
  }
  return transactions.map((item) => <TransactionRow key={item.transactionId} item={item} {...context} />);
}
