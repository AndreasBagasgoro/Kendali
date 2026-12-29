import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from './icons';

/** Kelompok baris di dalam satu kartu, dengan judul bila ada. */
export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      {title && (
        <Text accessibilityRole="header" className="font-strong text-body text-ink">
          {title}
        </Text>
      )}
      <View className="rounded-3xl border border-white bg-white/60 py-1 pl-5 pr-3">{children}</View>
    </View>
  );
}

interface RowProps {
  name: string;
  value?: string;
  /** Tanpa ini baris hanya menampilkan data. */
  onPress?: () => void;
  icon?: IconName;
  /** `action`: nilainya ajakan, misalnya "Ganti". */
  tone?: 'plain' | 'action' | 'danger';
  isBusy?: boolean;
}

export function Row({ name, value, onPress, icon, tone = 'plain', isBusy = false }: RowProps) {
  const label = value ? `${name}, ${value}` : name;
  const content = (
    <>
      <Text className={`font-strong text-body ${tone === 'danger' ? 'text-danger' : 'text-ink'}`}>
        {name}
      </Text>
      {value !== undefined && (
        <Text
          className={`flex-1 text-right text-body ${tone === 'action' ? 'font-strong text-link' : 'font-regular text-ink-soft'}`}
        >
          {value}
        </Text>
      )}
      {icon && <Icon name={icon} color="#3A4C6E" />}
    </>
  );
  const box = 'min-h-[52px] flex-row items-center gap-2 py-2';

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} className={box}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: isBusy, disabled: isBusy }}
      disabled={isBusy}
      onPress={onPress}
      className={`${box} active:opacity-60`}
    >
      {content}
    </Pressable>
  );
}
