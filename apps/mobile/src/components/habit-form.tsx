import { type CreateHabitInput, createHabitSchema, type Schedule } from '@kendali/shared-schema';
import { Text, View } from 'react-native';
import { isSameSchedule } from '@/lib/habits';
import { useForm } from '@/lib/use-form';
import { Button } from './button';
import { ErrorMessage } from './error-message';
import { HabitIconField } from './habit-icon-field';
import { ScheduleField } from './schedule-field';
import { BackHeader, Screen } from './screen';
import { TextField } from './text-field';

type HabitValues = Omit<CreateHabitInput, 'clientRequestId'>;
const habitSchema = createHabitSchema.omit({ clientRequestId: true });

function ScheduleNote({ from, to }: { from: Schedule; to: Schedule }) {
  if (isSameSchedule(from, to)) return null;
  return (
    <View className="rounded-[18px] bg-[#FBEFD0] p-4">
      <Text accessibilityLiveRegion="polite" className="font-regular text-note text-ink">
        {from.type === to.type
          ? 'Berlaku mulai hari ini. Streak tetap berlanjut.'
          : 'Berlaku mulai hari ini. Streak mulai dari awal karena bentuk jadwalnya berubah.'}
      </Text>
    </View>
  );
}

interface HabitFormProps {
  title: string;
  saveTitle: string;
  initial: HabitValues;
  /** Habit baru: belum ada jadwal lama yang perlu dijelaskan. */
  isNew?: boolean;
  onSave: (input: HabitValues) => Promise<void>;
}

export function HabitForm({ title, saveTitle, initial, isNew = false, onSave }: HabitFormProps) {
  const form = useForm(habitSchema, initial, onSave);
  return (
    <Screen header={<BackHeader title={title} />}>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Nama"
        placeholder="Misalnya Jalan pagi"
        autoCapitalize="sentences"
        returnKeyType="done"
        {...form.field('name')}
      />
      <HabitIconField {...form.field('icon')} />
      <ScheduleField
        initial={initial.schedule}
        error={form.errors['schedule.days']}
        onChange={(schedule) => form.change({ schedule })}
      />
      {!isNew && <ScheduleNote from={initial.schedule} to={form.values.schedule} />}
      <Button title={saveTitle} busy={form.isBusy} onPress={form.submit} />
    </Screen>
  );
}
