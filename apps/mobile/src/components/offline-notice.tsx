import { Text } from 'react-native';
import { Icon } from './icons';
import { GlassPanel } from './screen';

export function OfflineNotice() {
  return (
    <GlassPanel>
      <Icon name="offline" color="#FFFFFF" />
      <Text accessibilityRole="alert" className="mt-4 font-strong text-heading text-on-blue">
        Tidak bisa terhubung ke server
      </Text>
      <Text className="mt-2 font-regular text-body text-on-blue">
        Periksa koneksi internetmu, lalu coba lagi.
      </Text>
    </GlassPanel>
  );
}
