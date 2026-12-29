import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Group, Row } from '@/components/list';
import { OfflineNotice } from '@/components/offline-notice';
import { GlassPanel, Screen } from '@/components/screen';
import { useProfile, useRetry } from '@/lib/queries';
import { cityOf, todayIn } from '@/lib/timezone';
import { useSession } from '@/stores/session';

export default function Today() {
  const router = useRouter();
  const isOffline = useSession((session) => session.status === 'offline');
  const { data: profile, isError } = useProfile();
  const { isRetrying, retry } = useRetry();

  if (!profile && (isOffline || isError || isRetrying)) {
    return (
      <Screen
        hasTabBar
        header={
          <View className="gap-6 pb-9 pt-4">
            <Text accessibilityRole="header" className="font-display text-title text-on-blue">
              Hari ini
            </Text>
            <OfflineNotice />
          </View>
        }
      >
        <Text className="mb-1 font-strong text-heading text-ink">
          Kamu tetap masuk. Datamu muncul lagi setelah terhubung.
        </Text>
        <Button title="Coba lagi" busy={isRetrying} onPress={retry} />
      </Screen>
    );
  }

  return (
    <Screen
      hasTabBar
      header={
        <View className="pb-9">
          <Text className="font-regular text-note text-on-blue-soft">
            {profile ? todayIn(profile.timezone) : ' '}
          </Text>
          <Text accessibilityRole="header" className="font-display text-title text-on-blue">
            {profile?.name ?? ' '}
          </Text>
          <View className="mt-6">
            <GlassPanel>
              <Text className="font-strong text-heading text-on-blue">Sisa jatah hari ini</Text>
              <View className="my-5 h-4 rounded-full border border-dashed border-white/70" />
              <Text className="font-regular text-body text-on-blue">
                Di sini kamu akan melihat berapa yang masih boleh kamu belanjakan hari ini.
              </Text>
            </GlassPanel>
          </View>
        </View>
      }
    >
      {profile && (
        <>
          <Text accessibilityRole="header" className="font-strong text-heading text-ink">
            Mulai dengan memeriksa nama dan zona waktumu
          </Text>
          <Group>
            <Row name="Nama" value={profile.name} icon="next" onPress={() => router.push('/name')} />
            <Row
              name="Zona waktu"
              value={cityOf(profile.timezone)}
              icon="next"
              onPress={() => router.push('/timezone')}
            />
          </Group>
          <Button title="Periksa profil" onPress={() => router.navigate('/settings')} />
        </>
      )}
    </Screen>
  );
}
