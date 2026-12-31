import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { formatMoney } from '@/lib/money';
import { GlassPanel } from './screen';

interface SummaryPanelProps {
  label: string;
  total: string;
  /** Angka kecil di bawah total. `text` menggantikan `amount` untuk yang bukan uang. */
  figures?: ({ label: string } & ({ amount: string } | { text: string }))[];
  children?: ReactNode;
}

/** Panel di kepala layar dengan satu angka utama. */
export function SummaryPanel({ label, total, figures = [], children }: SummaryPanelProps) {
  return (
    <GlassPanel isCompact>
      <Text className="font-strong text-body text-on-blue">{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} className="font-display text-title text-on-blue">
        {formatMoney(total)}
      </Text>
      {figures.length > 0 && (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {figures.map((figure) => {
            const value = 'text' in figure ? figure.text : formatMoney(figure.amount);
            return (
              <View
                key={figure.label}
                accessible
                accessibilityLabel={`${figure.label}, ${value}`}
                className="min-w-[45%] flex-1"
              >
                <Text className="font-regular text-note text-on-blue">{figure.label}</Text>
                <Text className="font-strong text-note text-on-blue">{value}</Text>
              </View>
            );
          })}
        </View>
      )}
      {children}
    </GlassPanel>
  );
}
