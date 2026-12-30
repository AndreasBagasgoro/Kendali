import { useState } from 'react';
import { Text } from 'react-native';
import { ErrorMessage } from '@/components/error-message';
import { habitIconLooks } from '@/components/habit-icon-field';
import { ItemRow, TextButton } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { scheduleText, updateHabit } from '@/lib/habits';
import { useHabits } from '@/lib/queries';
import { useAction } from '@/lib/use-form';

export default function ArchivedHabits() {
  const habits = useHabits();
  const { errors, isBusy, run } = useAction();
  const [restoring, setRestoring] = useState<string>();
  const archived = habits.data?.filter((habit) => habit.isArchived);

  function restore(habitId: string) {
    setRestoring(habitId);
    void run(() => updateHabit(habitId, { isArchived: false }));
  }

  return (
    <Screen isDense header={<BackHeader title="Habit diarsipkan" />}>
      <ErrorMessage message={errors.form} />
      {!archived && <LoadState queries={[habits]} />}
      {archived && (
        <Text className="font-regular text-body text-ink-soft">
          {archived.length > 0
            ? 'Habit di sini tidak muncul di Hari ini. Riwayatnya tetap tersimpan.'
            : 'Tidak ada habit yang diarsipkan.'}
        </Text>
      )}
      {archived?.map(({ habitId, name, icon, schedule }) => (
        <ItemRow key={habitId} icon={habitIconLooks[icon].icon} name={name} detail={scheduleText(schedule)}>
          <TextButton
            title={isBusy && restoring === habitId ? 'Memulihkan' : 'Pulihkan'}
            label={`Pulihkan ${name}`}
            isBusy={isBusy}
            onPress={() => restore(habitId)}
          />
        </ItemRow>
      ))}
    </Screen>
  );
}
