import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Button } from './button';

interface InvitationProps {
  title: string;
  message: string;
  action: string;
  isSecondary?: boolean;
  onPress: () => void;
}

/** Ajakan memulai, untuk bagian yang belum punya data. */
function Invitation({ title, message, action, isSecondary, onPress }: InvitationProps) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="font-strong text-heading text-ink">
        {title}
      </Text>
      <Text className="font-regular text-body text-ink-soft">{message}</Text>
      <Button variant={isSecondary ? 'secondary' : 'primary'} title={action} onPress={onPress} />
    </View>
  );
}

export function AccountInvitation() {
  const router = useRouter();
  return (
    <Invitation
      title="Mulai dengan akun pertamamu"
      message="Akun adalah tempat uangmu disimpan, misalnya rekening bank, dompet digital, atau uang tunai."
      action="Tambah akun"
      onPress={() => router.push('/account/new')}
    />
  );
}

export function HabitInvitation({ isSecondary }: { isSecondary?: boolean }) {
  const router = useRouter();
  return (
    <Invitation
      title="Mulai dengan satu habit kecil"
      message="Misalnya jalan pagi atau membaca 10 halaman. Tandai setiap kali selesai."
      action="Tambah habit"
      isSecondary={isSecondary}
      onPress={() => router.push('/habit/new')}
    />
  );
}
