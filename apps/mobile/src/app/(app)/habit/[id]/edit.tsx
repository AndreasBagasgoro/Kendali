import { useRouter } from 'expo-router';
import { HabitForm } from '@/components/habit-form';
import { HabitScreen } from '@/components/habit-screen';
import { updateHabit } from '@/lib/habits';

const TITLE = 'Ubah habit';

export default function EditHabit() {
  const router = useRouter();
  return (
    <HabitScreen title={TITLE}>
      {({ habitId, name, icon, schedule }) => (
        <HabitForm
          title={TITLE}
          saveTitle="Simpan perubahan"
          initial={{ name, icon, schedule }}
          onSave={async (input) => {
            await updateHabit(habitId, input);
            router.back();
          }}
        />
      )}
    </HabitScreen>
  );
}
