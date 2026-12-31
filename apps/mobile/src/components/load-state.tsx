import { ActivityIndicator, View } from 'react-native';
import { useRetry } from '@/lib/queries';
import { useSession } from '@/stores/session';
import { Button } from './button';
import { ErrorMessage } from './error-message';

interface LoadStateProps {
  /** Semua data yang dibutuhkan layar. */
  queries: { data: unknown; isError: boolean }[];
  /** Pesan untuk satu bagian layar, bila bagian lainnya tetap tampil. */
  message?: string;
}

/** Pengganti isi layar selama datanya belum ada: sedang dimuat, atau gagal dan bisa dicoba lagi. */
export function LoadState({ queries, message }: LoadStateProps) {
  const isOffline = useSession((session) => session.status === 'offline');
  const { isRetrying, retry } = useRetry();
  const hasFailed = queries.some(({ data, isError }) => !data && (isOffline || isError));

  if (hasFailed || isRetrying) {
    return (
      <>
        <ErrorMessage message={message ?? 'Tidak bisa terhubung ke server. Periksa koneksi internetmu.'} />
        <Button variant={message ? 'secondary' : 'primary'} title="Coba lagi" busy={isRetrying} onPress={retry} />
      </>
    );
  }
  return (
    <View className="items-center py-10">
      <ActivityIndicator accessibilityLabel="Memuat" size="large" color="#1F3C9A" />
    </View>
  );
}
