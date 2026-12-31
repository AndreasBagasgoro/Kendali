import { ActivityIndicator, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsWaking } from '@/lib/wake-server';
import { Glow, Gradient } from './gradients';

function Notice() {
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-3 rounded-[18px] bg-[#FBEFD0] p-4"
      style={{ boxShadow: '0 10px 24px -6px rgba(11,42,85,0.28)' }}
    >
      <ActivityIndicator color="#0B2A55" />
      <Text className="flex-1 font-regular text-note text-ink">
        Server sedang bangun. Biasanya kurang dari satu menit.
      </Text>
    </View>
  );
}

/** Pengganti layar pembuka selama sesi menunggu server. */
export function WakingScreen() {
  return (
    <View className="flex-1 justify-center bg-[#144777] px-5">
      <Gradient name="background" />
      <Glow />
      <Text accessibilityRole="header" className="mb-6 text-center font-display text-title text-on-blue">
        Kendali
      </Text>
      <Notice />
    </View>
  );
}

/** Keterangan di atas layar yang sedang dibuka, tanpa menghalangi sentuhan. */
export function WakingNotice() {
  const insets = useSafeAreaInsets();
  const isWaking = useIsWaking();
  if (!isWaking) return null;
  return (
    <View pointerEvents="none" className="absolute left-5 right-5" style={{ bottom: insets.bottom + 104 }}>
      <Notice />
    </View>
  );
}
