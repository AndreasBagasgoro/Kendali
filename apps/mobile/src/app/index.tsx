import { Text, View } from 'react-native';
import { useSession } from '@/stores/session';

const labels = {
  loading: 'Memuat',
  signedOut: 'Belum masuk',
  signedIn: 'Sudah masuk',
  offline: 'Tidak bisa terhubung ke server',
};

// Halaman sementara untuk memastikan aplikasi berjalan. Diganti saat desain dipilih.
export default function Index() {
  const status = useSession((session) => session.status);

  return (
    <View className="flex-1 items-center justify-center bg-white">
      <Text className="text-2xl font-bold text-black">Kendali</Text>
      <Text className="mt-2 text-base text-neutral-600">{labels[status]}</Text>
    </View>
  );
}
