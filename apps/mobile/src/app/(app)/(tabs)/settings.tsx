import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorMessage } from '@/components/error-message';
import { Group, Row } from '@/components/list';
import { Logo } from '@/components/logo';
import { Screen } from '@/components/screen';
import { linkGoogle } from '@/lib/account';
import { logout, logoutAll } from '@/lib/auth';
import { formError } from '@/lib/form-error';
import { getGoogleIdToken, isGoogleAvailable } from '@/lib/google';
import { useProfile, useRetry, useSignInMethods } from '@/lib/queries';
import { cityOf } from '@/lib/timezone';
import { useSession } from '@/stores/session';

async function logoutEverywhere() {
  if (await logoutAll()) return;
  Alert.alert(
    'Perangkat lain mungkin masih masuk',
    'Ponsel ini sudah keluar, tetapi server belum menjawab. Masuk lagi saat terhubung ke internet, lalu ulangi.',
  );
}

export default function Settings() {
  const router = useRouter();
  const isOffline = useSession((session) => session.status === 'offline');
  const profile = useProfile();
  const methods = useSignInMethods();
  const { isRetrying, retry } = useRetry();
  const [googleError, setGoogleError] = useState<string>();
  const [isLinking, setLinking] = useState(false);
  const [isConfirming, setConfirming] = useState(false);

  const isMissingData =
    (!profile.data && (isOffline || profile.isError)) ||
    (!methods.data && (isOffline || methods.isError));
  const hasGoogle = methods.data?.includes('google');

  async function link() {
    setGoogleError(undefined);
    setLinking(true);
    try {
      const idToken = await getGoogleIdToken();
      if (!idToken) return;
      await linkGoogle(idToken);
      await methods.refetch();
    } catch (error) {
      setGoogleError(formError(error).form);
    } finally {
      setLinking(false);
    }
  }

  return (
    <Screen
      hasTabBar
      header={
        <Text accessibilityRole="header" className="pb-6 font-display text-title text-on-blue">
          Pengaturan
        </Text>
      }
    >
      {(isMissingData || isRetrying) && (
        <>
          <ErrorMessage message="Tidak bisa terhubung ke server. Periksa koneksi internetmu." />
          <Button title="Coba lagi" busy={isRetrying} onPress={retry} />
        </>
      )}

      {profile.data && (
        <Group title="Profil">
          <Row name="Nama" value={profile.data.name} icon="next" onPress={() => router.push('/name')} />
          <Row name="Email" value={profile.data.email} icon="lock" />
          <Row
            name="Zona waktu"
            value={cityOf(profile.data.timezone)}
            icon="next"
            onPress={() => router.push('/timezone')}
          />
        </Group>
      )}

      <Group title="Keuangan">
        <Row name="Kategori" icon="next" onPress={() => router.push('/categories')} />
      </Group>

      {methods.data && (
        <>
          <ErrorMessage message={googleError} />
          <Group title="Cara masuk">
            <Row
              name="Password"
              value={methods.data.includes('password') ? 'Ganti' : 'Buat'}
              tone="action"
              icon="next"
              onPress={() => router.push('/password')}
            />
            {hasGoogle && <Row name="Google" value="Tertaut" />}
            {!hasGoogle && isGoogleAvailable() && (
              <Row
                name="Google"
                value={isLinking ? 'Menautkan' : 'Tautkan'}
                tone="action"
                icon="next"
                isBusy={isLinking}
                onPress={link}
              />
            )}
          </Group>
        </>
      )}

      <Group title="Sesi">
        <Row name="Keluar" onPress={() => void logout()} />
        <Row
          name="Keluar dari semua perangkat"
          tone="danger"
          onPress={() => setConfirming(true)}
        />
      </Group>

      <View className="items-center py-4">
        <Logo height={26} tone="dark" />
      </View>

      <ConfirmSheet
        isOpen={isConfirming}
        title="Keluar dari semua perangkat?"
        message="Kamu perlu masuk lagi di ponsel ini dan di perangkat lain."
        confirmTitle="Keluar dari semua"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void logoutEverywhere();
        }}
      />
    </Screen>
  );
}
