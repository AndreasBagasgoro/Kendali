import { useState } from 'react';
import { formatMoney, formatMoneyInput, parseMoneyInput } from './money';

const toInput = (value: string) => value && formatMoneyInput(formatMoney(value));

/**
 * `value` adalah teks untuk API, misalnya "150000.50"; yang tampil "Rp150.000,50".
 * "Rp" ikut di dalam isian: sebagai teks terpisah, tingginya tidak sejajar dengan angkanya di ponsel.
 */
export function useMoneyInput(value: string, onChangeText: (value: string) => void) {
  const [text, setText] = useState(() => toInput(value));
  return {
    value: text && `Rp${text}`,
    placeholder: 'Rp0',
    onChangeText(typed: string) {
      const amount = typed.replace(/[Rp]/g, '');
      setText(formatMoneyInput(amount));
      onChangeText(parseMoneyInput(amount));
    },
  };
}
