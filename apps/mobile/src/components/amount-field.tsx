import { Text, TextInput, View } from 'react-native';
import { useMoneyInput } from '@/lib/use-money-input';

/** Ukuran huruf terbesar yang masih memuat isian sepanjang ini, termasuk "Rp", di layar selebar 360. */
function amountSize(length: number): number {
  if (length <= 11) return 48;
  if (length <= 13) return 40;
  if (length <= 15) return 34;
  return length <= 19 ? 28 : 24;
}

interface AmountFieldProps {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
}

/** Nominal besar di atas latar biru. */
export function AmountField({ label = 'Nominal', value, onChangeText, error, autoFocus }: AmountFieldProps) {
  const input = useMoneyInput(value, onChangeText);
  return (
    <View>
      <Text className="font-strong text-note text-on-blue">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error}
        autoFocus={autoFocus}
        keyboardType="number-pad"
        maxFontSizeMultiplier={1.1}
        placeholderTextColor="#C9D9EE"
        selectionColor="#FFFFFF"
        className="h-[68px] border-b border-white/70 p-0 font-display text-on-blue"
        style={{ fontSize: amountSize(input.value.length) }}
        {...input}
      />
      {error && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="mt-2 self-start rounded-xl bg-danger-soft px-3 py-1 font-strong text-note text-danger"
        >
          {error}
        </Text>
      )}
    </View>
  );
}
