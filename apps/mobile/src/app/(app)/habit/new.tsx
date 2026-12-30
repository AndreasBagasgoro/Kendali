import { useRouter } from 'expo-router';
import { useState } from 'react';
import { HabitForm } from '@/components/habit-form';
import { everyDay } from '@/components/schedule-field';
import { createHabit } from '@/lib/habits';
import { newRequestId } from '@/lib/save';

export default function NewHabit() {
  const router = useRouter();
  // Satu kode untuk satu layar, supaya menekan Simpan lagi tidak membuat dua habit.
  const [clientRequestId] = useState(newRequestId);
  return (
    <HabitForm
      isNew
      title="Tambah habit"
      saveTitle="Simpan habit"
      initial={{ name: '', icon: 'other', schedule: everyDay }}
      onSave={async (input) => {
        await createHabit({ ...input, clientRequestId });
        router.back();
      }}
    />
  );
}
