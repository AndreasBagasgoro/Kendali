import { TextInput, View } from 'react-native';
import { formatMoney } from '@/lib/money';
import { useMoneyInput } from '@/lib/use-money-input';
import { ItemRow } from './list';

interface ShareInputProps {
  label: string;
  value: string;
  onChange: (amount: string) => void;
}

function ShareInput({ label, value, onChange }: ShareInputProps) {
  const input = useMoneyInput(value, onChange);
  return (
    <View className="w-[42%] rounded-2xl border border-line bg-white/80">
      <TextInput
        accessibilityLabel={label}
        keyboardType="number-pad"
        maxFontSizeMultiplier={1.4}
        placeholderTextColor="#3A4C6E"
        selectionColor="#1F3C9A"
        selectTextOnFocus
        className="min-h-[46px] w-full px-3 text-right font-strong text-body text-ink"
        {...input}
      />
    </View>
  );
}

interface ShareFieldProps {
  /** Kosong untuk pengguna sendiri. */
  friend?: string;
  detail: string;
  amount: string;
  /** Tanpa ini nominalnya hanya ditampilkan. */
  onChange?: (amount: string) => void;
}

/** Bagian satu orang dalam split bill. */
export function ShareField({ friend, detail, amount, onChange }: ShareFieldProps) {
  const name = friend ?? 'Kamu';
  if (!onChange) return <ItemRow person={name} name={name} detail={detail} amount={amount && formatMoney(amount)} />;
  return (
    <ItemRow person={name} name={name} detail={detail}>
      <ShareInput label={friend ? `Bagian ${friend}` : 'Bagianmu'} value={amount} onChange={onChange} />
    </ItemRow>
  );
}
