import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-error';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Permintaan yang ditolak API tidak akan berhasil bila diulang; gangguan jaringan mungkin.
      retry: (count, error) =>
        count < 2 && error instanceof ApiError && error.isTemporary && error.code !== 'SERVER_ASLEEP',
    },
  },
});
