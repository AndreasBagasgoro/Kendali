import { Text, View } from 'react-native';
import type { Category } from '@/lib/finance';
import { IconGrid } from './icon-grid';
import { TextButton } from './list';
import { FieldError } from './text-field';

interface CategoryFieldProps {
  categories: Category[];
  type: Category['type'];
  value: string;
  onChangeText: (categoryId: string) => void;
  onAdd: () => void;
  error?: string;
}

export function CategoryField({ categories, type, value, onChangeText, onAdd, error }: CategoryFieldProps) {
  const options = categories
    .filter((category) => category.type === type)
    .map(({ categoryId, name, icon }) => ({ value: categoryId, label: name, icon: icon ?? 'other' }) as const);
  return (
    <View className="gap-2">
      <Text className="font-strong text-body text-ink">Kategori</Text>
      {error && <FieldError message={error} />}
      {options.length > 0 ? (
        <IconGrid hasNames label="Kategori" options={options} value={value} onChange={onChangeText} />
      ) : (
        <View className="flex-row items-center gap-3">
          <Text className="flex-1 font-regular text-body text-ink-soft">
            {type === 'expense' ? 'Belum ada kategori pengeluaran.' : 'Belum ada kategori pemasukan.'}
          </Text>
          <TextButton title="Tambah kategori" onPress={onAdd} />
        </View>
      )}
    </View>
  );
}
