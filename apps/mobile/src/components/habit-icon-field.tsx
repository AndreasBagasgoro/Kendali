import { type HabitIcon, habitIcons } from '@kendali/shared-schema';
import { Text, View } from 'react-native';
import { IconGrid } from './icon-grid';
import type { IconName } from './icons';

export const habitIconLooks: Record<HabitIcon, { label: string; icon: IconName }> = {
  exercise: { label: 'Barbel', icon: 'exercise' },
  walk: { label: 'Sepatu', icon: 'walk' },
  read: { label: 'Buku', icon: 'read' },
  study: { label: 'Topi wisuda', icon: 'education' },
  write: { label: 'Pensil', icon: 'write' },
  water: { label: 'Tetes air', icon: 'water' },
  food: { label: 'Mangkuk', icon: 'food' },
  sleep: { label: 'Bulan', icon: 'sleep' },
  health: { label: 'Hati', icon: 'health' },
  worship: { label: 'Rumah ibadah', icon: 'worship' },
  clean: { label: 'Kilau', icon: 'clean' },
  other: { label: 'Titik tiga', icon: 'other' },
};
const options = habitIcons.map((value) => ({ value, ...habitIconLooks[value] }));

export function HabitIconField({ value, onChangeText }: { value: string; onChangeText: (icon: string) => void }) {
  return (
    <View className="gap-2">
      <Text className="font-strong text-note text-ink">Ikon</Text>
      <IconGrid label="Ikon" options={options} value={value} onChange={onChangeText} />
    </View>
  );
}
