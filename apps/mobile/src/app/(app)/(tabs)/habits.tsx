import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { habitIconLooks } from '@/components/habit-icon-field';
import { Icon } from '@/components/icons';
import { Group, ItemRow, Row, SectionTitle } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { Screen } from '@/components/screen';
import { type Habit, scheduleText } from '@/lib/habits';
import { useHabits } from '@/lib/queries';

function HabitItem({ habit }: { habit: Habit }) {
  const router = useRouter();
  return (
    <ItemRow
      icon={habitIconLooks[habit.icon].icon}
      name={habit.name}
      detail={scheduleText(habit.schedule)}
      onPress={() => router.push({ pathname: '/habit/[id]/edit', params: { id: habit.habitId } })}
    >
      <Icon name="next" color="#3A4C6E" />
    </ItemRow>
  );
}

export default function Habits() {
  const router = useRouter();
  const habits = useHabits();
  const addHabit = () => router.push('/habit/new');

  const header = (
    <View className="pb-6">
      <Text accessibilityRole="header" className="font-display text-title text-on-blue">
        Habit
      </Text>
    </View>
  );

  if (!habits.data) {
    return (
      <Screen hasTabBar header={header}>
        <LoadState queries={[habits]} />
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
          <HabitItem key={habit.habitId} habit={habit} />
        ))}
      </View>
      {others.length > 0 && (
        <View>
          <SectionTitle title="Lainnya" />
          {others.map((habit) => (
            <HabitItem key={habit.habitId} habit={habit} />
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
