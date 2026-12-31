import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { type Habit, scheduleText, setHabitLog } from '@/lib/habits';
import { useAction } from '@/lib/use-form';
import { habitIconLooks } from './habit-icon-field';
import { Icon } from './icons';
import { ItemRow } from './list';
import { MarkButton } from './mark-button';
import { FieldError } from './text-field';

interface HabitRowProps {
  habit: Habit;
  today: string;
  /** Keterangan di bawah nama; biasanya jadwalnya. */
  detail?: string;
}

/** Baris habit: menekannya membuka detail, tombol di kanannya menandai hari ini. */
export function HabitRow({ habit, today, detail }: HabitRowProps) {
  const router = useRouter();
  const { errors, isBusy, run } = useAction();
  const { habitId, name, icon, schedule } = habit;
  const { isDue } = habit.today;
  return (
    <View>
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          <ItemRow
            icon={habitIconLooks[icon].icon}
            name={name}
            detail={detail ?? scheduleText(schedule)}
            onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habitId } })}
          >
            {!isDue && <Icon name="next" color="#3A4C6E" />}
          </ItemRow>
        </View>
        {isDue && (
          <MarkButton
            habit={habit}
            today={today}
            isBusy={isBusy}
            onMark={(date, status) => void run(() => setHabitLog(habitId, date, status))}
          />
        )}
      </View>
      {errors.form && <FieldError message={errors.form} />}
    </View>
  );
}
