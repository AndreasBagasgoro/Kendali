import { useLocalSearchParams } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Text } from 'react-native';
import type { Account } from '@/lib/finance';
import { useAccounts } from '@/lib/queries';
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
  const found = accounts.data?.find(({ accountId }) => accountId === id);
  // Akun yang baru dihapus tetap digambar sampai layarnya selesai tertutup.
  const [account, setAccount] = useState(found);
  if (found && found !== account) setAccount(found);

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
