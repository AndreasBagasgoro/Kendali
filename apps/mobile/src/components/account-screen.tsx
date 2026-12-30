import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import type { Account } from '@/lib/finance';
import { useAccounts } from '@/lib/queries';
import { useKept } from '@/lib/use-kept';
import { LoadState } from './load-state';
import { BackHeader, Screen } from './screen';

interface AccountScreenProps {
  title: string;
  children: (account: Account) => ReactNode;
}

/** Memuat akun dari alamat layar, lalu menggambar isinya setelah akunnya ada. */
export function AccountScreen({ title, children }: AccountScreenProps) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const accounts = useAccounts();
  const account = useKept(accounts.data?.find(({ accountId }) => accountId === id));

  if (account) return children(account);
  return (
    <Screen header={<BackHeader title={title} />}>
      {accounts.data ? (
        <Text className="font-regular text-body text-ink">Akun ini tidak ditemukan.</Text>
      ) : (
        <LoadState queries={[accounts]} />
      )}
    </Screen>
  );
}
