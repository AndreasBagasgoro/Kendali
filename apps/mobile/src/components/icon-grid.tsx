import { Pressable, Text, View } from 'react-native';
import { Gradient } from './gradients';
import { Icon, type IconName } from './icons';

interface IconGridProps {
  label: string;
  options: { value: string; label: string; icon: IconName }[];
  value: string;
  onChange: (value: string) => void;
  /** Nama di bawah ikon. Tanpa ini nama hanya dibacakan pembaca layar. */
  hasNames?: boolean;
}

/** Pilihan ikon bulat, empat per baris. */
export function IconGrid({ label, options, value, onChange, hasNames = false }: IconGridProps) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-y-3">
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: isSelected }}
            onPress={() => onChange(option.value)}
            className="w-1/4 items-center gap-1 active:opacity-70"
          >
            <View className="h-12 w-12 items-center justify-center rounded-full bg-white/80">
              {isSelected && <Gradient name="action" radius={999} />}
              <Icon name={option.icon} color={isSelected ? '#FFFFFF' : '#1F3C9A'} />
            </View>
            {hasNames && (
              <Text maxFontSizeMultiplier={1.3} className="text-center font-strong text-tab text-ink">
                {option.label}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
