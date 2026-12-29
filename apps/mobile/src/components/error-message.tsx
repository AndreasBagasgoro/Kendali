import { Text, View } from 'react-native';
import { Icon } from './icons';

/** Pesan di atas formulir. Tidak menampilkan apa pun bila tidak ada kesalahan. */
export function ErrorMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <View className="flex-row items-center gap-3 rounded-[18px] bg-danger-soft p-4">
      <Icon name="alert" color="#A3191F" />
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="flex-1 font-strong text-note text-danger"
      >
        {message}
      </Text>
    </View>
  );
}
