import { Pressable, Text, View } from 'react-native';

interface SegmentFieldProps<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  value: string;
  onChange: (value: T) => void;
}

/** Pilihan berjajar di atas latar biru. */
export function SegmentField<T extends string>({ label, options, value, onChange }: SegmentFieldProps<T>) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className="flex-row rounded-full border border-white/25 bg-[#0B2B55]/60 p-1"
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: isSelected }}
            onPress={() => onChange(option.value)}
            className={`min-h-11 flex-1 items-center justify-center rounded-full ${isSelected ? 'bg-white' : ''}`}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              className={`font-strong text-note ${isSelected ? 'text-ink' : 'text-on-blue'}`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
