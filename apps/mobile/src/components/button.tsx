import { ActivityIndicator, Pressable, Text } from 'react-native';
import { Gradient } from './gradients';
import { GoogleLogo } from './icons';

const variants = {
  primary: { box: '', text: 'text-white', spinner: '#FFFFFF' },
  google: { box: 'border border-white bg-white/80', text: 'text-ink', spinner: '#0F2544' },
  secondary: { box: 'border border-line bg-white/70', text: 'text-ink', spinner: '#0F2544' },
  danger: { box: 'bg-danger', text: 'text-white', spinner: '#FFFFFF' },
  /** Tindakan berbahaya yang jarang dipakai, tanpa latar. */
  quietDanger: { box: '', text: 'text-danger', spinner: '#A3191F' },
};

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: keyof typeof variants;
  /** Menunggu server: tombol tidak bisa ditekan lagi. */
  busy?: boolean;
  /** Belum bisa ditekan; alasannya harus tampil di dekat tombol. */
  isDisabled?: boolean;
}

export function Button({ title, onPress, variant = 'primary', busy = false, isDisabled = false }: ButtonProps) {
  const { box, text, spinner } = variants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy, disabled: busy || isDisabled }}
      disabled={busy || isDisabled}
      onPress={onPress}
      className={`min-h-[54px] flex-row items-center justify-center gap-2 rounded-full px-6 py-3 active:opacity-80 ${isDisabled ? 'opacity-50' : ''} ${box}`}
      style={variant === 'primary' && { boxShadow: '0 8px 20px -4px rgba(11,42,85,0.22)' }}
    >
      {variant === 'primary' && <Gradient name="action" radius={999} />}
      {busy ? <ActivityIndicator color={spinner} /> : variant === 'google' && <GoogleLogo />}
      <Text className={`shrink text-center font-strong text-body ${text}`}>{title}</Text>
    </Pressable>
  );
}
