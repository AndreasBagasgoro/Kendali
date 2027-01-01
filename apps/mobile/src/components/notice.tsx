import { Text, View } from 'react-native';

/** Keterangan yang perlu diperhatikan, tetapi bukan kesalahan. */
export function Notice({ message }: { message: string }) {
  return (
    <View className="rounded-[18px] bg-[#FCEFCB] p-4">
      <Text accessibilityLiveRegion="polite" className="font-regular text-note text-ink">
        {message}
      </Text>
    </View>
  );
}
