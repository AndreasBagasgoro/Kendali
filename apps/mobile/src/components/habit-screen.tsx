import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import type { Habit } from '@/lib/habits';
import { useHabits } from '@/lib/queries';
import { useKept } from '@/lib/use-kept';
import { LoadState } from './load-state';
import { BackHeader, Screen } from './screen';

interface HabitScreenProps {
  title: string;
  children: (habit: Habit) => ReactNode;
}

/** Memuat habit dari alamat layar, lalu menggambar isinya setelah habitnya ada. */
export function HabitScreen({ title, children }: HabitScreenProps) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const habits = useHabits();
  const habit = useKept(habits.data?.find(({ habitId }) => habitId === id));

  if (habit) return children(habit);
  return (
    <Screen header={<BackHeader title={title} />}>
      {habits.data ? (
        <Text className="font-regular text-body text-ink">Habit ini tidak ditemukan.</Text>
      ) : (
        <LoadState queries={[habits]} />
      )}
    </Screen>
  );
}
