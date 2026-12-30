import { Platform } from 'react-native';
import { useMoneyInput } from '@/lib/use-money-input';
import { TextField } from './text-field';

interface BalanceFieldProps {
  label: string;
  /** Teks untuk API, misalnya "150000.50"; yang tampil sudah memakai titik ribuan. */
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  hint?: string;
  autoFocus?: boolean;
  selectTextOnFocus?: boolean;
  onSubmitEditing?: () => void;
}

/** Saldo boleh negatif, jadi papan angkanya harus punya tanda minus. */
export function BalanceField({ value, onChangeText, ...field }: BalanceFieldProps) {
  return (
    <TextField
      {...field}
      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
      returnKeyType="done"
      {...useMoneyInput(value, onChangeText)}
    />
  );
}
