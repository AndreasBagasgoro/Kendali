import { ScrollView } from 'react-native';
import type { Account, Category } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { accountTypeLooks } from './account-type-field';
import type { IconName } from './icons';
import { ItemRow } from './list';

export interface Option {
  value: string;
  name: string;
  detail: string;
  icon: IconName;
  amount?: string;
}

export const accountOptions = (accounts: Account[]): Option[] =>
  accounts.map(({ accountId, name, type, currentBalance, isArchived }) => ({
    value: accountId,
    name,
    detail: isArchived ? 'Diarsipkan' : accountTypeLooks[type].label,
    icon: accountTypeLooks[type].icon,
    amount: formatMoney(currentBalance),
  }));

export const categoryOptions = (categories: Category[]): Option[] =>
  categories.map(({ categoryId, name, type, icon }) => ({
    value: categoryId,
    name,
    detail: type === 'expense' ? 'Keluar' : 'Masuk',
    icon: icon ?? 'other',
  }));

interface OptionListProps {
  options: Option[];
  value: string;
  onSelect: (value: string) => void;
}

/** Daftar pilihan di dalam lembar; bisa digulir bila panjang. */
export function OptionList({ options, value, onSelect }: OptionListProps) {
  return (
    <ScrollView bounces={false} className="shrink grow-0">
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <ItemRow
            key={option.value}
            icon={option.icon}
            name={option.name}
            detail={isSelected ? 'Dipilih' : option.detail}
            isSelected={isSelected}
            amount={option.amount}
            onPress={() => onSelect(option.value)}
          />
        );
      })}
    </ScrollView>
  );
}
