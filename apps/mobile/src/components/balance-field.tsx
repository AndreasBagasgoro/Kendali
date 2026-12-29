import { useState } from 'react';
import { Platform } from 'react-native';
import { formatMoney, formatMoneyInput, parseMoneyInput } from '@/lib/money';
import { TextField } from './text-field';

interface BalanceFieldProps {
  label: string;
  /** Teks untuk API, misalnya "150000.50"; yang tampil sudah memakai titik ribuan. */
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  hint?: string;
  selectTextOnFocus?: boolean;
  onSubmitEditing?: () => void;
}

const toInput = (value: string) => value && formatMoneyInput(formatMoney(value));

/** Saldo boleh negatif, jadi papan angkanya harus punya tanda minus. */
export function BalanceField({ value, onChangeText, ...field }: BalanceFieldProps) {
  const [text, setText] = useState(() => toInput(value));
  return (
    <TextField
      {...field}
      prefix="Rp"
      placeholder="0"
      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
      returnKeyType="done"
      value={text}
      onChangeText={(typed) => {
        setText(formatMoneyInput(typed));
        onChangeText(parseMoneyInput(typed));
      }}
    />
  );
}
