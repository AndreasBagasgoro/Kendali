import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { HabitRow } from '@/components/habit-row';
import { Group, Row, SectionTitle } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { Screen } from '@/components/screen';
import { useHabits, useProfile, useToday } from '@/lib/queries';

export default function Habits() {
  const router = useRouter();
  const profile = useProfile();
  const habits = useHabits();
  const today = useToday();
  const addHabit = () => router.push('/habit/new');

  const header = (
    <View className="pb-6">
      <Text accessibilityRole="header" className="font-display text-title text-on-blue">
        Habit
      </Text>
    </View>
  );

  if (!habits.data || !today) {
    return (
      <Screen hasTabBar header={header}>
        <LoadState queries={[profile, habits]} />
      </Screen>
    );
  }
  if (habits.data.length === 0) {
    return (
      <Screen hasTabBar header={header}>
        <Text accessibilityRole="header" className="font-strong text-heading text-ink">
          Mulai dengan satu habit kecil
        </Text>
        <Text className="font-regular text-body text-ink-soft">
          Misalnya jalan pagi atau membaca 10 halaman. Tandai setiap kali selesai.
        </Text>
        <Button title="Tambah habit" onPress={addHabit} />
      </Screen>
    );
  }

  const active = habits.data.filter((habit) => !habit.isArchived);
  const archivedCount = habits.data.length - active.length;
  const due = active.filter((habit) => habit.today.isDue);
  const others = active.filter((habit) => !habit.today.isDue);

  return (
    <Screen hasTabBar isDense header={header}>
      <View>
        <SectionTitle title="Hari ini" action="Tambah habit" onAction={addHabit} />
        {due.length === 0 && (
          <Text className="font-regular text-body text-ink-soft">
            {active.length === 0 ? 'Semua habitmu sedang diarsipkan.' : 'Tidak ada habit yang dijadwalkan hari ini.'}
          </Text>
        )}
        {due.map((habit) => (
          <HabitRow key={habit.habitId} habit={habit} today={today} />
        ))}
      </View>
      {others.length > 0 && (
        <View>
          <SectionTitle title="Lainnya" />
          {others.map((habit) => (
            <HabitRow key={habit.habitId} habit={habit} today={today} />
          ))}
        </View>
      )}
      {archivedCount > 0 && (
        <Group>
          <Row
            name="Habit diarsipkan"
            value={String(archivedCount)}
            icon="next"
            onPress={() => router.push('/habit/archived')}
          />
        </Group>
      )}
    </Screen>
  );
}
