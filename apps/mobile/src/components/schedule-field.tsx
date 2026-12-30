import type { Schedule } from '@kendali/shared-schema';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { weekDays } from '@/lib/habits';
import { ChipField } from './chip-field';
import { FieldError } from './text-field';

const allDays = weekDays.map(({ day }) => day);
export const everyDay: Schedule = { type: 'days', days: allDays };

const kinds = [
  { value: 'daily' as const, label: 'Setiap hari' },
  { value: 'days' as const, label: 'Hari tertentu' },
  { value: 'weekly' as const, label: 'Beberapa kali seminggu' },
];

interface Draft {
  kind: (typeof kinds)[number]['value'];
  days: number[];
  times: number;
}

const toDraft = (schedule: Schedule): Draft =>
  schedule.type === 'weekly'
    ? { kind: 'weekly', days: [], times: schedule.times }
    : schedule.days.length === allDays.length
      ? { kind: 'daily', days: [], times: 3 }
      : { kind: 'days', days: schedule.days, times: 3 };

function toSchedule({ kind, days, times }: Draft): Schedule {
  if (kind === 'weekly') return { type: 'weekly', times };
  return kind === 'daily' ? everyDay : { type: 'days', days };
}

interface CircleProps {
  role: 'checkbox' | 'radio';
  text: string;
  label: string;
  isSelected: boolean;
  onPress: () => void;
}

function Circle({ role, text, label, isSelected, onPress }: CircleProps) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      className={`h-11 w-11 items-center justify-center rounded-full border active:opacity-80 ${isSelected ? 'border-link bg-link' : 'border-line bg-white/70'}`}
    >
      <Text
        maxFontSizeMultiplier={1.2}
        className={`font-strong text-note ${isSelected ? 'text-white' : 'text-ink'}`}
      >
        {text}
      </Text>
    </Pressable>
  );
}

interface ScheduleFieldProps {
  /** Jadwal awal. Setelah itu isian ini mengingat pilihannya sendiri, juga untuk bentuk yang sedang tidak dipilih. */
  initial: Schedule;
  error?: string;
  onChange: (schedule: Schedule) => void;
}

export function ScheduleField({ initial, error, onChange }: ScheduleFieldProps) {
  const [draft, setDraft] = useState(() => toDraft(initial));
  const { kind, days, times } = draft;

  function change(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    setDraft(next);
    onChange(toSchedule(next));
  }

  const circles = 'flex-row flex-wrap justify-between gap-y-2';
  return (
    <View className="gap-2">
      <ChipField label="Jadwal" options={kinds} value={kind} onChange={(value) => change({ kind: value })} />
      {kind === 'days' && (
        <View accessibilityLabel="Hari" className={circles}>
          {weekDays.map(({ day, name, short }) => (
            <Circle
              key={day}
              role="checkbox"
              text={short}
              label={name}
              isSelected={days.includes(day)}
              onPress={() => change({ days: allDays.filter((item) => days.includes(item) !== (item === day)) })}
            />
          ))}
        </View>
      )}
      {kind === 'weekly' && (
        <View accessibilityRole="radiogroup" accessibilityLabel="Berapa kali seminggu" className={circles}>
          {[1, 2, 3, 4, 5, 6].map((count) => (
            <Circle
              key={count}
              role="radio"
              text={String(count)}
              label={`${count} kali seminggu`}
              isSelected={count === times}
              onPress={() => change({ times: count })}
            />
          ))}
        </View>
      )}
      {error && <FieldError message={error} />}
    </View>
  );
}
