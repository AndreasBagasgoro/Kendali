import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { GoogleButton } from '@/components/google-button';
import { GlassPanel, Screen } from '@/components/screen';
import { SignInLink } from '@/components/sign-in-link';
import { formError } from '@/lib/form-error';

/** Contoh tampilan, bukan data pengguna. */
function SamplePanel() {
  return (
    <View accessible accessibilityLabel="Contoh: sisa jatah hari ini Rp105.000 dari Rp150.000">
      <GlassPanel>
        <Text className="font-strong text-body text-on-blue">Sisa jatah hari ini</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} className="mt-1 font-display text-amount text-on-blue">
          Rp105.000
        </Text>
        <View className="mt-5 h-3 overflow-hidden rounded-full bg-[#071B38]/65">
          <View className="h-3 w-[70%] rounded-full bg-[#F2C260]" />
        </View>
        <Text className="mt-5 font-strong text-note text-on-blue">Terpakai Rp45.000 dari Rp150.000</Text>
      </GlassPanel>
    </View>
  );
}

export default function Welcome() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [isBusy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setError(undefined);
    setBusy(true);
    try {
      await action();
    } catch (cause) {
      setError(formError(cause).form);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      header={
        <View className="gap-6 pb-10">
          <Text className="font-strong text-heading text-on-blue">Kendali</Text>
          <SamplePanel />
        </View>
      }
    >
      <View className="grow gap-2">
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          Lihat sisa jatahmu sebelum belanja
        </Text>
        <Text className="font-regular text-body text-ink-soft">
          Uang, tabungan, dan kebiasaanmu di satu tempat.
        </Text>
      </View>
      <View className="gap-3">
        <ErrorMessage message={error} />
        <Button title="Daftar dengan email" onPress={() => router.push('/register')} />
        <GoogleButton isBusy={isBusy} run={run} />
        <SignInLink onPress={() => router.push('/login')} />
      </View>
    </Screen>
  );
}
