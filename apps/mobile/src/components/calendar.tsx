import { type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { addDays, fullDate, monthCells, shiftMonth } from '@/lib/date';
import { Gradient } from './gradients';
import { Icon } from './icons';

/** Batas paling awal yang diterima API. */
const FIRST_MONTH = '2000-01';
const weekdays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function MonthButton({ icon, label, isDisabled, onPress }: {
  icon: 'prev' | 'next';
  label: string;
  isDisabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      className={`h-11 w-11 items-center justify-center active:opacity-60 ${isDisabled ? 'opacity-30' : ''}`}
    >
      <Icon name={icon} color="#0F2544" />
    </Pressable>
  );
}

interface MonthGridProps {
  /** YYYY-MM */
  month: string;
  /** Tanggal terakhir; bulan sesudahnya tidak bisa dibuka. */
  max: string;
  onChange: (month: string) => void;
  /** Isi kotak satu tanggal, setinggi 44. */
  children: (date: string) => ReactNode;
}

/** Kerangka kalender satu bulan, dari Senin sampai Minggu. */
export function MonthGrid({ month, max, onChange, children }: MonthGridProps) {
  return (
    <>
      <View className="flex-row items-center">
        <MonthButton
          icon="prev"
          label="Bulan sebelumnya"
          isDisabled={month <= FIRST_MONTH}
          onPress={() => onChange(shiftMonth(month, -1))}
        />
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          className="flex-1 text-center font-strong text-heading text-ink"
        >
          {fullDate(`${month}-01`).replace(/^\d+ /, '')}
        </Text>
        <MonthButton
          icon="next"
          label="Bulan berikutnya"
          isDisabled={month >= max.slice(0, 7)}
          onPress={() => onChange(shiftMonth(month, 1))}
        />
      </View>
      <View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="flex-row pb-1">
          {weekdays.map((day) => (
            <Text key={day} maxFontSizeMultiplier={1.3} className="flex-1 text-center font-strong text-tab text-ink-soft">
              {day}
            </Text>
          ))}
        </View>
        <View className="flex-row flex-wrap">
          {monthCells(month).map((date, index) => (
            <View key={index} className="h-11 w-[14.28%]">
              {date && children(date)}
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

interface CalendarProps {
  value: string;
  today: string;
  min?: string;
  /** Tanggal terakhir yang bisa dipilih; biasanya hari ini. */
  max?: string;
  shortcuts?: { label: string; date: string }[];
  onSelect: (date: string) => void;
}

const recentDays = (today: string) => [
  { label: 'Hari ini', date: today },
  { label: 'Kemarin', date: addDays(today, -1) },
];

/** Kalender untuk memilih satu tanggal. */
export function Calendar(props: CalendarProps) {
  const { value, today, min = '', max = today, shortcuts = recentDays(today), onSelect } = props;
  const [month, setMonth] = useState(value.slice(0, 7));
  return (
    <>
      <MonthGrid month={month} max={max} onChange={setMonth}>
        {(date) => {
          const isSelected = date === value;
          const isDisabled = date > max || date < min;
          return (
            <Pressable
              testID={date}
              accessibilityRole="button"
              accessibilityLabel={fullDate(date)}
              accessibilityState={{ selected: isSelected, disabled: isDisabled }}
              disabled={isDisabled}
              onPress={() => onSelect(date)}
              className="flex-1 items-center justify-center active:opacity-60"
            >
              <View className="h-11 w-11 items-center justify-center">
                {isSelected && <Gradient name="action" radius={999} />}
                <Text
                  maxFontSizeMultiplier={1.5}
                  className={`font-strong text-body ${isSelected ? 'text-white' : isDisabled ? 'text-ink-soft/50' : 'text-ink'}`}
                >
                  {Number(date.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        }}
      </MonthGrid>
      <View className="flex-row flex-wrap gap-2">
        {shortcuts.filter(({ date }) => date >= min && date <= max).map(({ label, date }) => {
          const isSelected = date === value;
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(date)}
              className={`min-h-11 justify-center rounded-full border px-4 py-1 active:opacity-80 ${isSelected ? 'border-link bg-link' : 'border-line bg-white/70'}`}
            >
              <Text className={`font-strong text-note ${isSelected ? 'text-white' : 'text-ink'}`}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}
