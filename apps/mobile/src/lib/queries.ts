import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSession } from '../stores/session';
import { getProfile, getSignInMethods } from './account';
import { restoreSession } from './auth';
import { todayDate } from './date';
import {
  FINANCE,
  getAccounts,
  getCategories,
  getLastAccount,
  getSummary,
  getTransaction,
  getTransactions,
  type TransactionFilter,
} from './finance';
import { getHabitDays, getHabits, HABITS } from './habits';
import { queryClient } from './query-client';

const useIsSignedIn = () => useSession((session) => session.status === 'signedIn');

export const useProfile = () =>
  useQuery({ queryKey: ['profile'], queryFn: getProfile, enabled: useIsSignedIn() });

export const useSignInMethods = () =>
  useQuery({ queryKey: ['sign-in-methods'], queryFn: getSignInMethods, enabled: useIsSignedIn() });

export const useAccounts = () =>
  useQuery({ queryKey: [FINANCE, 'accounts'], queryFn: getAccounts, enabled: useIsSignedIn() });

export const useCategories = () =>
  useQuery({ queryKey: [FINANCE, 'categories'], queryFn: getCategories, enabled: useIsSignedIn() });

export const useTransactions = (filter: TransactionFilter) =>
  useQuery({
    queryKey: [FINANCE, 'transactions', filter],
    queryFn: () => getTransactions(filter),
    enabled: useIsSignedIn(),
  });

/** Termasuk yang diarsipkan. */
export const useHabits = () =>
  useQuery({ queryKey: [HABITS, 'list'], queryFn: getHabits, enabled: useIsSignedIn() });

/** Status setiap tanggal dalam satu bulan (YYYY-MM). */
export const useHabitDays = (habitId: string, month: string) =>
  useQuery({
    queryKey: [HABITS, 'days', habitId, month],
    queryFn: () => getHabitDays(habitId, month),
    enabled: useIsSignedIn(),
  });

/** Riwayat per halaman, terbaru lebih dulu. `loadMore` dipanggil saat daftar digulir sampai bawah. */
export function useHistory(filter: TransactionFilter) {
  const queryKey = [FINANCE, 'history', filter];
  const history = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => getTransactions({ ...filter, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: useIsSignedIn(),
  });

  async function loadMore() {
    // Halaman yang gagal hanya diulang lewat tombolnya, bukan terus-menerus selama digulir.
    if (!history.hasNextPage || history.isFetchingNextPage || history.isFetchNextPageError) return;
    // Daftar hanya memberi tahu sekali, jadi penyegaran yang sedang berjalan ditunggu, bukan dilewati.
    if (queryClient.isFetching({ queryKey, exact: true })) await history.refetch({ cancelRefetch: false });
    await history.fetchNextPage({ cancelRefetch: false });
  }
  return { history, loadMore };
}

/** Untuk mengisi formulir, jadi selalu dimuat baru dan tidak diambil dari simpanan. */
export const useTransaction = (transactionId: string) =>
  useQuery({
    queryKey: ['transaction', transactionId],
    queryFn: () => getTransaction(transactionId),
    enabled: useIsSignedIn(),
    gcTime: 0,
  });

export const useLastAccount = () =>
  useQuery({ queryKey: ['last-account'], queryFn: getLastAccount, gcTime: 0 });

/** Tanggal hari ini bagi pengguna; kosong selama profilnya belum dimuat. */
export function useToday(): string | undefined {
  const { data: profile } = useProfile();
  return profile && todayDate(profile.timezone);
}

/** Pemasukan dan pengeluaran sejak tanggal 1 bulan ini. */
export function useMonthSummary() {
  const isSignedIn = useIsSignedIn();
  const today = useToday();
  return useQuery({
    queryKey: [FINANCE, 'summary', today],
    queryFn: () => getSummary(`${today!.slice(0, 8)}01`, today!),
    enabled: isSignedIn && today !== undefined,
  });
}

/** Untuk tombol "Coba lagi": memulihkan sesi bila perlu, lalu memuat ulang data yang tampil. */
export function useRetry() {
  const [isRetrying, setRetrying] = useState(false);

  async function retry() {
    setRetrying(true);
    try {
      if (useSession.getState().status === 'offline') await restoreSession();
      else await queryClient.refetchQueries({ type: 'active' });
    } catch {
      // Penyimpanan ponsel gagal dibaca: layar tetap menawarkan coba lagi.
    } finally {
      setRetrying(false);
    }
  }
  return { isRetrying, retry };
}
