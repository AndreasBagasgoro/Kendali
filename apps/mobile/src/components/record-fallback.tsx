import { Text } from 'react-native';
import { ApiError } from '@/lib/api-error';
import { LoadState } from './load-state';
import { BackHeader, Screen } from './screen';

interface Query {
  data: unknown;
  isError: boolean;
}

interface RecordFallbackProps {
  title: string;
  /** Data yang dibuka dari alamat layar. */
  record: Query & { error: unknown };
  /** Data lain yang dibutuhkan layarnya. */
  others: Query[];
}

/** Pengganti layar detail: sedang dimuat, gagal, atau datanya sudah tidak ada. */
export function RecordFallback({ title, record, others }: RecordFallbackProps) {
  const { error } = record;
  return (
    <Screen header={<BackHeader title={title} />}>
      {error instanceof ApiError && error.status === 404 ? (
        <Text className="font-regular text-body text-ink">{error.message}</Text>
      ) : (
        <LoadState queries={[record, ...others]} />
      )}
    </Screen>
  );
}
