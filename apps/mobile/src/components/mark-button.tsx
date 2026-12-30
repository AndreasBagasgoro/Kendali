import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import type { Habit, HabitStatus } from '@/lib/habits';
import { DayStatusSheet, statusNames } from './day-status-sheet';
import { Gradient } from './gradients';
import { Icon } from './icons';

const looks = {
  done: { title: 'Selesai', icon: 'check', color: '#1B6E3C', text: 'text-income' },
  skipped: { title: 'Dilewati', icon: 'skip', color: '#3A4C6E', text: 'text-ink-soft' },
} as const;

interface MarkButtonProps {
  habit: Habit;
  today: string;
  isBusy: boolean;
  onMark: (date: string, status: HabitStatus | null) => void;
}

/** Status hari ini: "Tandai" langsung menyimpan selesai, status yang sudah ada membuka pilihannya. */
export function MarkButton({ habit, today, isBusy, onMark }: MarkButtonProps) {
  const [isOpen, setOpen] = useState(false);
  const { status } = habit.today;
  const look = status && looks[status];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status ? `${habit.name} ${statusNames[status]}, ubah` : `Tandai ${habit.name}`}
        accessibilityState={{ busy: isBusy, disabled: isBusy }}
        disabled={isBusy}
        onPress={() => (status ? setOpen(true) : onMark(today, 'done'))}
        className={`min-h-11 flex-row items-center justify-center gap-1 rounded-2xl active:opacity-80 ${look ? 'border border-white bg-white/70 pl-2 pr-3.5' : 'px-4'} ${isBusy ? 'opacity-60' : ''}`}
      >
        {look ? <Icon name={look.icon} color={look.color} /> : <Gradient name="mark" radius={16} />}
        <Text maxFontSizeMultiplier={1.4} className={`font-strong text-note ${look?.text ?? 'text-ink'}`}>
          {look?.title ?? 'Tandai'}
        </Text>
      </Pressable>
      <DayStatusSheet
        habit={habit}
        day={isOpen ? { date: today, status, isMissed: false } : undefined}
        today={today}
        onChoose={onMark}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
