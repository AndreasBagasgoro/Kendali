import type { AccountType } from '@kendali/shared-schema';
import { Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from './icons';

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

export function AccountTypeField({ value, onChangeText }: AccountTypeFieldProps) {
  return (
    <View className="gap-2">
      <Text className="font-strong text-note text-ink">Jenis</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Jenis" className="flex-row flex-wrap gap-2">
        {Object.entries(accountTypeLooks).map(([type, { label, icon }]) => {
          const isSelected = type === value;
          return (
            <Pressable
              key={type}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: isSelected }}
              onPress={() => onChangeText(type)}
              className={`min-h-11 flex-row items-center gap-1.5 rounded-full border py-1 pl-3 pr-4 active:opacity-80 ${isSelected ? 'border-link bg-link' : 'border-line bg-white/70'}`}
            >
              <Icon name={icon} color={isSelected ? '#FFFFFF' : '#0F2544'} />
              <Text className={`shrink font-strong text-note ${isSelected ? 'text-white' : 'text-ink'}`}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
