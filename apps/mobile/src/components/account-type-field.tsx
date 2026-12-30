import type { AccountType } from '@kendali/shared-schema';
import { ChipField } from './chip-field';
import type { IconName } from './icons';

export const accountTypeLooks: Record<AccountType, { label: string; icon: IconName }> = {
  bank: { label: 'Bank', icon: 'bank' },
  ewallet: { label: 'Dompet digital', icon: 'ewallet' },
  cash: { label: 'Tunai', icon: 'salary' },
  other: { label: 'Lainnya', icon: 'other' },
};

interface AccountTypeFieldProps {
  value: string;
  onChangeText: (value: string) => void;
}

const options = Object.entries(accountTypeLooks).map(([value, look]) => ({ value, ...look }));

export function AccountTypeField({ value, onChangeText }: AccountTypeFieldProps) {
  return <ChipField label="Jenis" options={options} value={value} onChange={onChangeText} />;
}
