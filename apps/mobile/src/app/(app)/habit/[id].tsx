import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorMessage } from '@/components/error-message';
import { HabitCalendar } from '@/components/habit-calendar';
import { HabitScreen } from '@/components/habit-screen';
import { Group, Row } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { MarkButton } from '@/components/mark-button';
import { BackHeader, GlassPanel, Screen } from '@/components/screen';
import { deleteHabit, type Habit, type HabitStatus, scheduleText, setHabitLog, updateHabit } from '@/lib/habits';
import { useProfile, useToday } from '@/lib/queries';
import { useAction } from '@/lib/use-form';

const unitNames = { day: 'hari', week: 'minggu' };

function Figure({ label, value, spoken = value, className }: {
  label: string;
  value: string;
  spoken?: string;
  className: string;
}) {
  return (
    <View accessible accessibilityLabel={`${label}, ${spoken}`} className={className}>
      <Text className="font-strong text-body text-on-blue">{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} className="font-display text-title text-on-blue">
        {value}
      </Text>
    </View>
  );
}

function HabitDetail({ habit }: { habit: Habit }) {
  const router = useRouter();
  const profile = useProfile();
  const today = useToday();
  const { errors, isBusy, run } = useAction();
  const [confirming, setConfirming] = useState<'archive' | 'delete'>();
  const { habitId, name, schedule, streak, consistency, week, hasLogs } = habit;
  // Setelah target minggu ini tercapai, jadwal mingguan tetap boleh ditandai.
  const canMark = habit.today.isDue || schedule.type === 'weekly';

  const mark = (date: string, status: HabitStatus | null) => void run(() => setHabitLog(habitId, date, status));
  const closeWith = (change: () => Promise<void>) => {
    setConfirming(undefined);
    void run(async () => {
      await change();
      router.back();
    });
  };

  return (
    <Screen
      isDense
      header={
        <View className="pb-5">
          <BackHeader title={name} />
          <GlassPanel isCompact>
            <View className="flex-row gap-3">
              <Figure
                label="Streak"
                value={`${streak.count} ${unitNames[streak.unit]}`}
                className="flex-[1.4]"
              />
              <Figure
                label="Konsistensi"
                value={consistency === null ? '–' : `${consistency}%`}
                spoken={consistency === null ? 'belum ada' : undefined}
                className="flex-1"
              />
            </View>
          </GlassPanel>
        </View>
      }
    >
      <ErrorMessage message={errors.form} />
      {today ? (
        <>
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text accessibilityRole="header" className="font-strong text-heading text-ink">
                Hari ini
              </Text>
              <Text className="font-regular text-note text-ink-soft">
                {week ? `${scheduleText(schedule)}, sudah ${week.done}` : scheduleText(schedule)}
              </Text>
            </View>
            {canMark && <MarkButton habit={habit} today={today} isBusy={isBusy} onMark={mark} />}
          </View>
          <HabitCalendar habit={habit} today={today} isBusy={isBusy} onMark={mark} />
        </>
      ) : (
        <LoadState queries={[profile]} />
      )}
      <Group>
        <Row
          name="Ubah habit"
          icon="next"
          onPress={() => router.push({ pathname: '/habit/[id]/edit', params: { id: habitId } })}
        />
        {hasLogs ? (
          <Row name="Arsipkan habit" icon="next" isBusy={isBusy} onPress={() => setConfirming('archive')} />
        ) : (
          <Row name="Hapus habit" icon="next" tone="danger" isBusy={isBusy} onPress={() => setConfirming('delete')} />
        )}
      </Group>

      <ConfirmSheet
        isOpen={confirming === 'archive'}
        title={`Arsipkan ${name}?`}
        message="Habit ini tidak muncul lagi di Hari ini. Riwayatnya tetap ada dan habit ini bisa dipulihkan."
        confirmTitle="Arsipkan"
        tone="primary"
        onConfirm={() => closeWith(() => updateHabit(habitId, { isArchived: true }))}
        onCancel={() => setConfirming(undefined)}
      />
      <ConfirmSheet
        isOpen={confirming === 'delete'}
        title={`Hapus ${name}?`}
        message="Habit ini belum pernah ditandai, jadi tidak ada riwayat yang hilang. Setelah dihapus, habit ini tidak bisa dikembalikan."
        confirmTitle="Hapus"
        onConfirm={() => closeWith(() => deleteHabit(habitId))}
        onCancel={() => setConfirming(undefined)}
      />
    </Screen>
  );
}

export default function HabitPage() {
  return <HabitScreen title="Habit">{(habit) => <HabitDetail habit={habit} />}</HabitScreen>;
}
