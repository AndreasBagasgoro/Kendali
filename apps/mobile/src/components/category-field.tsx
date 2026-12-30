import { Pressable, Text, View } from 'react-native';
import type { Category } from '@/lib/finance';
import { Gradient } from './gradients';
import { Icon } from './icons';
import { FieldError } from './text-field';

interface CategoryFieldProps {
  categories: Category[];
  value: string;
  onChangeText: (categoryId: string) => void;
  error?: string;
}

export function CategoryField({ categories, value, onChangeText, error }: CategoryFieldProps) {
  return (
    <View className="gap-2">
      <Text className="font-strong text-body text-ink">Kategori</Text>
      {error && <FieldError message={error} />}
      <View accessibilityRole="radiogroup" accessibilityLabel="Kategori" className="flex-row flex-wrap gap-y-3">
        {categories.map(({ categoryId, name, icon }) => {
          const isSelected = categoryId === value;
          return (
            <Pressable
              key={categoryId}
              accessibilityRole="radio"
              accessibilityLabel={name}
              accessibilityState={{ checked: isSelected }}
              onPress={() => onChangeText(categoryId)}
              className="w-1/4 items-center gap-1 active:opacity-70"
            >
              <View className="h-12 w-12 items-center justify-center rounded-full bg-white/80">
                {isSelected && <Gradient name="action" radius={999} />}
                <Icon name={icon ?? 'other'} color={isSelected ? '#FFFFFF' : '#1F3C9A'} />
              </View>
              <Text maxFontSizeMultiplier={1.3} className="text-center font-strong text-tab text-ink">
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
