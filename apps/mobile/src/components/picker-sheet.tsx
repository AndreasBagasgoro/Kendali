import { ScrollView } from 'react-native';
import type { Account } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { accountTypeLooks } from './account-type-field';
import { Button } from './button';
import { ItemRow } from './list';
import { Sheet } from './sheet';

interface PickerSheetProps {
  isOpen: boolean;
  title: string;
  accounts: Account[];
  selectedId: string;
  onSelect: (accountId: string) => void;
  onClose: () => void;
}

export function PickerSheet({ isOpen, title, accounts, selectedId, onSelect, onClose }: PickerSheetProps) {
  return (
    <Sheet isOpen={isOpen} title={title} onClose={onClose}>
      <ScrollView bounces={false} className="shrink grow-0">
        {accounts.map(({ accountId, name, type, currentBalance }) => (
          <ItemRow
            key={accountId}
            icon={accountTypeLooks[type].icon}
            name={name}
            detail={accountId === selectedId ? 'Dipilih' : accountTypeLooks[type].label}
            isSelected={accountId === selectedId}
            amount={formatMoney(currentBalance)}
            onPress={() => onSelect(accountId)}
          />
        ))}
      </ScrollView>
      <Button variant="secondary" title="Batal" onPress={onClose} />
    </Sheet>
  );
}
