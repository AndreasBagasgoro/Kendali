import { Pressable, Text } from 'react-native';

export function SignInLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sudah punya akun? Masuk"
      onPress={onPress}
      className="min-h-11 items-center justify-center active:opacity-60"
    >
      <Text className="text-center font-regular text-body text-ink-soft">
        Sudah punya akun? <Text className="font-strong text-link">Masuk</Text>
      </Text>
    </Pressable>
  );
}
