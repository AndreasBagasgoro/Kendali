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
  /** Ikon di depan nama. */
  leadIcon?: IconName;
  /** Untuk nilai yang bisa sangat panjang. */
  maxLines?: number;
}

export function Row(props: RowProps) {
  const { name, value, onPress, icon, tone = 'plain', isBusy = false, leadIcon, maxLines } = props;
  const label = value ? `${name}, ${value}` : name;
  const content = (
    <>
      {leadIcon && <Icon name={leadIcon} color="#1F3C9A" />}
      <Text
        className={`font-strong text-body ${value === undefined ? 'flex-1' : 'max-w-[60%]'} ${tone === 'danger' ? 'text-danger' : 'text-ink'}`}
      >
        {name}
      </Text>
      {value !== undefined && (
        <Text
          numberOfLines={maxLines}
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

interface SwitchRowProps {
  name: string;
  detail: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** Baris dengan sakelar; seluruh barisnya bisa ditekan. */
export function SwitchRow({ name, detail, value, onChange }: SwitchRowProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={`${name}, ${detail}`}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      className="min-h-[60px] flex-row items-center gap-3 py-2 pr-1 active:opacity-60"
    >
      <View className="flex-1">
        <Text className="font-strong text-body text-ink">{name}</Text>
        <Text className="font-regular text-note text-ink-soft">{detail}</Text>
      </View>
      <View
        className={`h-8 w-[52px] justify-center rounded-full border px-[3px] ${value ? 'items-end border-link bg-link' : 'items-start border-line bg-white'}`}
      >
        <View className={`h-6 w-6 rounded-full ${value ? 'bg-white' : 'bg-line'}`} />
      </View>
    </Pressable>
  );
}

interface SectionTitleProps {
  title: string;
  action?: string;
  /** Dibacakan pembaca layar bila `action` saja kurang jelas. */
  actionLabel?: string;
  onAction?: () => void;
}

/** Judul bagian dengan tombol teks di kanannya. */
export function SectionTitle({ title, action, actionLabel, onAction }: SectionTitleProps) {
  return (
    <View className="min-h-11 flex-row items-center gap-3">
      <Text accessibilityRole="header" className="flex-1 font-strong text-heading text-ink">
        {title}
      </Text>
      {action && <TextButton title={action} label={actionLabel} onPress={onAction} />}
    </View>
  );
}

interface TextButtonProps {
  title: string;
  label?: string;
  isBusy?: boolean;
  onPress?: () => void;
}

export function TextButton({ title, label = title, isBusy = false, onPress }: TextButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: isBusy, disabled: isBusy }}
      disabled={isBusy}
      onPress={onPress}
      className="min-h-11 min-w-11 items-end justify-center active:opacity-60"
    >
      <Text className={`font-strong text-body text-link ${isBusy ? 'opacity-60' : ''}`}>{title}</Text>
    </Pressable>
  );
}

interface ItemRowProps {
  /** Tanpa ikon, lingkarannya berisi huruf pertama `person`. */
  icon?: IconName;
  person?: string;
  iconColor?: string;
  name: string;
  detail: string;
  /** Keterangan yang perlu diperhatikan, misalnya lewat jatuh tempo. */
  isUrgent?: boolean;
  amount?: string;
  /** Keterangan di bawah `amount`. */
  amountDetail?: string;
  isIncome?: boolean;
  isSelected?: boolean;
  onPress?: () => void;
  /** Tombol di kanan, sebagai pengganti `amount`. */
  children?: ReactNode;
}

/** Baris dengan ikon bulat: akun, transaksi, atau teman. */
export function ItemRow(props: ItemRowProps) {
  const { icon, iconColor = '#1F3C9A', person = '', name, detail, isUrgent = false } = props;
  const { amount, amountDetail, isIncome = false, isSelected, onPress, children } = props;
  const detailLook = isUrgent
    ? 'font-strong text-danger'
    : isSelected
      ? 'font-strong text-link'
      : 'font-regular text-ink-soft';
  const label = [name, detail, amount, amountDetail].filter(Boolean).join(', ');
  const content = (
    <>
      <View className="h-11 w-11 items-center justify-center rounded-full bg-white/80">
        {icon ? (
          <Icon name={icon} color={iconColor} />
        ) : (
          <Text maxFontSizeMultiplier={1.2} className="font-strong text-body text-link">
            {/* Dipecah per huruf utuh, supaya emoji tidak terpotong. */}
            {[...person][0]?.toUpperCase()}
          </Text>
        )}
      </View>
      <View className="flex-1">
        <Text className="font-strong text-body text-ink">{name}</Text>
        <Text className={`text-note ${detailLook}`}>{detail}</Text>
      </View>
      {amount && (
        <View className="max-w-[60%] items-end">
          <Text className={`text-right font-strong text-body ${isIncome ? 'text-income' : 'text-ink'}`}>{amount}</Text>
          {amountDetail && <Text className="font-regular text-note text-ink-soft">{amountDetail}</Text>}
        </View>
      )}
      {children}
    </>
  );
  const box = 'min-h-[60px] flex-row items-center gap-3 py-1.5';

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: isSelected }}
        onPress={onPress}
        className={`${box} active:opacity-60`}
      >
        {content}
      </Pressable>
    );
  }
  // Baris yang berisi tombol tidak digabung, supaya tombolnya tetap terjangkau pembaca layar.
  return children ? (
    <View className={box}>{content}</View>
  ) : (
    <View accessible accessibilityLabel={label} className={box}>
      {content}
    </View>
  );
}
