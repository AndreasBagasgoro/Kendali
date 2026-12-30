import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { addDays, fullDate } from '@/lib/date';
import { EDITABLE_DAYS_BACK, type Habit, type HabitDay, type HabitStatus } from '@/lib/habits';
import { useHabitDays } from '@/lib/queries';
import { MonthGrid } from './calendar';
import { DayStatusSheet, statusNames } from './day-status-sheet';
import { LoadState } from './load-state';

/** Setiap status punya bentuk sendiri, supaya tidak hanya dibedakan dengan warna. */
const marks = {
  done: { path: 'M2.5 6.2l2.4 2.4L9.5 3.6', color: '#FFFFFF', circle: 'bg-link', text: 'text-white' },
  skipped: {
    path: 'M3 3v5.6l4.4-2.8zM9.2 3v5.6',
    color: '#3A4C6E',
    circle: 'border border-dashed border-line bg-white/70',
    text: 'text-ink-soft',
  },
  missed: { path: 'M3.4 3.2l5.2 5.2M8.6 3.2l-5.2 5.2', color: '#8E151A', circle: '', text: 'text-ink' },
};
type Mark = keyof typeof marks;

const markOf = (day?: HabitDay): Mark | null => (day?.isMissed ? 'missed' : (day?.status ?? null));

function MarkIcon({ mark }: { mark: Mark }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
      <Path
        d={marks[mark].path}
        stroke={marks[mark].color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function DayCircle({ date, mark, isToday }: { date: string; mark: Mark | null; isToday: boolean }) {
  const text = mark ? marks[mark].text : isToday ? 'text-ink' : 'text-ink-soft';
  return (
    <View className={`h-11 w-11 items-center justify-center rounded-full ${isToday ? 'border-2 border-link' : ''}`}>
      <View className={`h-[38px] w-[38px] items-center rounded-full pt-[3px] ${mark ? marks[mark].circle : ''}`}>
        <Text
          maxFontSizeMultiplier={1.1}
          className={`text-note ${text} ${mark || isToday ? 'font-strong' : 'font-regular'}`}
        >
          {Number(date.slice(8))}
        </Text>
        {mark && <MarkIcon mark={mark} />}
      </View>
    </View>
  );
}

const legend: { mark: Mark; label: string }[] = [
  { mark: 'done', label: 'Selesai' },
  { mark: 'skipped', label: 'Dilewati' },
  { mark: 'missed', label: 'Terlewat' },
];

interface HabitCalendarProps {
  habit: Habit;
  today: string;
  isBusy: boolean;
  onMark: (date: string, status: HabitStatus | null) => void;
}

/** Riwayat satu bulan. Hari ini dan beberapa hari sebelumnya bisa ditekan untuk diubah. */
export function HabitCalendar({ habit, today, isBusy, onMark }: HabitCalendarProps) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [editing, setEditing] = useState<HabitDay>();
  const days = useHabitDays(habit.habitId, month);
  const dayOf = new Map(days.data?.map((day) => [day.date, day]));
  const firstEditable = addDays(today, -EDITABLE_DAYS_BACK);
  const hasMissed = habit.schedule.type === 'days' || days.data?.some((day) => day.isMissed);

  return (
    <View className="gap-2">
      <MonthGrid month={month} today={today} onChange={setMonth}>
        {(date) => {
          const day = dayOf.get(date);
          const mark = markOf(day);
          const circle = <DayCircle date={date} mark={mark} isToday={date === today} />;
          const state = day?.status ? statusNames[day.status] : day?.isMissed ? 'terlewat' : undefined;
          const isEditable = date >= firstEditable && date <= today && (day?.isScheduled || day?.status);
          const box = 'flex-1 items-center justify-center';
          if (!day || !isEditable) {
            return (
              <View accessible accessibilityLabel={[fullDate(date), state].filter(Boolean).join(', ')} className={box}>
                {circle}
              </View>
            );
          }
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${fullDate(date)}, ${state ?? 'belum ditandai'}`}
              accessibilityState={{ disabled: isBusy }}
              disabled={isBusy}
              onPress={() => setEditing(day)}
              className={`${box} active:opacity-60`}
            >
              {circle}
            </Pressable>
          );
        }}
      </MonthGrid>
      {days.data ? (
        <View className="gap-1">
          <View className="flex-row flex-wrap gap-x-4 gap-y-1">
            {legend.map(
              ({ mark, label }) =>
                (mark !== 'missed' || hasMissed) && (
                  <View key={mark} className="flex-row items-center gap-1.5">
                    <View className={`h-[18px] w-[18px] items-center justify-center rounded-full ${marks[mark].circle}`}>
                      <MarkIcon mark={mark} />
                    </View>
                    <Text className="font-regular text-note text-ink-soft">{label}</Text>
                  </View>
                ),
            )}
          </View>
          <Text className="font-regular text-note text-ink-soft">
            {`Hari ini dan ${EDITABLE_DAYS_BACK} hari sebelumnya bisa diubah.`}
          </Text>
        </View>
      ) : (
        <LoadState queries={[days]} />
      )}
      <DayStatusSheet
        habit={habit}
        day={editing}
        today={today}
        onChoose={onMark}
        onClose={() => setEditing(undefined)}
      />
    </View>
  );
}
