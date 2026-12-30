import { Text, View } from 'react-native';
import { dayTitle } from '@/lib/date';
import type { Habit, HabitDay, HabitStatus } from '@/lib/habits';
import { useKept } from '@/lib/use-kept';
import { Button } from './button';
import { ItemRow } from './list';
import { Sheet } from './sheet';

export type MarkedDay = Pick<HabitDay, 'date' | 'status' | 'isMissed'>;

export const statusNames = { done: 'selesai', skipped: 'dilewati' };

interface DayStatusSheetProps {
  habit: Habit;
  /** Hari yang sedang diubah; kosong berarti lembarnya tertutup. */
  day?: MarkedDay;
  today: string;
  onChoose: (date: string, status: HabitStatus | null) => void;
  onClose: () => void;
}

export function DayStatusSheet({ habit, day, today, onChoose, onClose }: DayStatusSheetProps) {
  // Isinya tetap digambar selama lembarnya menutup.
  const shown = useKept(day);
  if (!shown) return null;

  const { date, status, isMissed } = shown;
  const isWeekly = habit.schedule.type === 'weekly';
  const week = date === today ? 'minggu ini' : 'minggu itu';
  const state = status ? `sekarang ${statusNames[status]}` : isMissed ? 'sekarang terlewat' : 'belum ditandai';

  function choose(next: HabitStatus | null) {
    onClose();
    if (next !== status) onChoose(date, next);
  }

  return (
    <Sheet isOpen={day !== undefined} title={dayTitle(date, today)} onClose={onClose}>
      <Text className="font-regular text-body text-ink-soft">{`${habit.name}, ${state}.`}</Text>
      <View className="mb-2">
        <ItemRow
          icon="check"
          iconColor="#1B6E3C"
          name="Selesai"
          detail={isWeekly ? `Dihitung untuk target ${week}` : 'Menambah streak'}
          onPress={() => choose('done')}
        />
        <ItemRow
          icon="skip"
          iconColor="#3A4C6E"
          name="Lewati"
          detail={isWeekly ? `Streak tidak putus karena ${week}` : 'Streak tidak putus dan tidak bertambah'}
          onPress={() => choose('skipped')}
        />
        {status && (
          <ItemRow
            icon="undo"
            iconColor="#3A4C6E"
            name="Batalkan tanda"
            detail="Kembali tanpa status"
            onPress={() => choose(null)}
          />
        )}
      </View>
      <Button variant="secondary" title="Tutup" onPress={onClose} />
    </Sheet>
  );
}
