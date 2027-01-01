import { Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from './icons';

interface ChipFieldProps<T extends string> {
  label: string;
  /** Labelnya hanya dibacakan pembaca layar. */
  isLabelHidden?: boolean;
  options: { value: T; label: string; icon?: IconName }[];
  value: string;
  onChange: (value: T) => void;
}

/** Satu pilihan dari beberapa label pendek. */
export function ChipField<T extends string>({ label, isLabelHidden = false, options, value, onChange }: ChipFieldProps<T>) {
  return (
    <View className="gap-2">
      {!isLabelHidden && <Text className="font-strong text-note text-ink">{label}</Text>}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: isSelected }}
              onPress={() => onChange(option.value)}
              className={`min-h-11 flex-row items-center gap-1.5 rounded-full border py-1 pr-4 active:opacity-80 ${option.icon ? 'pl-3' : 'pl-4'} ${isSelected ? 'border-link bg-link' : 'border-line bg-white/70'}`}
            >
              {option.icon && <Icon name={option.icon} color={isSelected ? '#FFFFFF' : '#0F2544'} />}
              <Text className={`shrink font-strong text-note ${isSelected ? 'text-white' : 'text-ink'}`}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
