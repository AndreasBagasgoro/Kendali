import type { CategoryIcon } from '@kendali/shared-schema';
import { Text, View } from 'react-native';
import { IconGrid } from './icon-grid';

const names: Record<CategoryIcon, string> = {
  food: 'Mangkuk',
  transport: 'Bus',
  shopping: 'Tas belanja',
  bill: 'Struk',
  health: 'Hati',
  fun: 'Putar',
  education: 'Topi wisuda',
  salary: 'Uang',
  bonus: 'Bintang',
  gift: 'Hadiah',
  other: 'Titik tiga',
};
const options = (Object.keys(names) as CategoryIcon[]).map((icon) => ({ value: icon, label: names[icon], icon }));

export function CategoryIconField({ value, onChangeText }: { value: string; onChangeText: (icon: string) => void }) {
  return (
    <View className="gap-2">
      <Text className="font-strong text-note text-ink">Ikon</Text>
      <IconGrid label="Ikon" options={options} value={value} onChange={onChangeText} />
    </View>
  );
}

/** Jenis kategori di atas latar biru. */
export const categoryTypes = [
  { value: 'expense' as const, label: 'Keluar' },
  { value: 'income' as const, label: 'Masuk' },
];
