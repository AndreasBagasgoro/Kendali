import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { AccountScreen } from '@/components/account-screen';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorMessage } from '@/components/error-message';
import { Group, Row, SectionTitle } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { BackHeader, GlassPanel, Screen } from '@/components/screen';
import { TransactionList } from '@/components/transaction-list';
import { type Account, deleteAccount, refreshFinance, updateAccount } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { useAccounts, useCategories, useToday, useTransactions } from '@/lib/queries';
import { useAction } from '@/lib/use-form';

function AccountDetail({ account }: { account: Account }) {
  const router = useRouter();
  const { accountId, name } = account;
  const accounts = useAccounts();
  const categories = useCategories();
  const transactions = useTransactions({ accountId, limit: 5 });
  const today = useToday();
  const { errors, isBusy, run } = useAction();
  const [confirming, setConfirming] = useState<'archive' | 'delete'>();
  const isUnused = transactions.data?.items.length === 0;

  function archive() {
    setConfirming(undefined);
    void run(async () => {
      await updateAccount(accountId, { isArchived: true });
      router.back();
    });
  }

  function remove() {
    setConfirming(undefined);
    void run(async () => {
      try {
        await deleteAccount(accountId);
        router.back();
      } finally {
        // Bila ditolak karena sudah punya riwayat, riwayat itu juga perlu tampil.
        void refreshFinance();
      }
    });
  }

  return (
    <Screen
      isDense
      header={
        <View className="pb-5">
          <BackHeader title={name} />
          <GlassPanel isCompact>
            <Text className="font-strong text-body text-on-blue">Saldo</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} className="font-display text-title text-on-blue">
              {formatMoney(account.currentBalance)}
            </Text>
          </GlassPanel>
        </View>
      }
    >
      <ErrorMessage message={errors.form} />
      <Group>
        <Row
          name="Sesuaikan saldo"
          icon="next"
          onPress={() => router.push({ pathname: '/account/[id]/adjust', params: { id: accountId } })}
        />
        <Row
          name="Ubah nama dan jenis"
          icon="next"
          onPress={() => router.push({ pathname: '/account/[id]/edit', params: { id: accountId } })}
        />
      </Group>
      <SectionTitle
        title="Transaksi"
        action={transactions.data?.items.length ? 'Lihat semua' : undefined}
        actionLabel="Lihat semua transaksi"
        onAction={() => router.push({ pathname: '/transactions', params: { accountId } })}
      />
      {accounts.data && categories.data && transactions.data && today ? (
        <View>
          <TransactionList
            transactions={transactions.data.items}
            accounts={accounts.data}
            categories={categories.data}
            today={today}
          />
        </View>
      ) : (
        <LoadState queries={[categories, transactions]} />
      )}
      <View className="gap-1 pt-2">
        <Button variant="secondary" title="Arsipkan akun" busy={isBusy} onPress={() => setConfirming('archive')} />
        {isUnused && !isBusy && (
          <Button variant="quietDanger" title="Hapus akun" onPress={() => setConfirming('delete')} />
        )}
      </View>

      <ConfirmSheet
        isOpen={confirming === 'archive'}
        title={`Arsipkan ${name}?`}
        message={`${name} tidak bisa lagi dipilih untuk transaksi baru. Riwayatnya tetap ada dan akun ini bisa dipulihkan.`}
        confirmTitle="Arsipkan"
        tone="primary"
        onConfirm={archive}
        onCancel={() => setConfirming(undefined)}
      />
      <ConfirmSheet
        isOpen={confirming === 'delete'}
        title={`Hapus ${name}?`}
        message="Akun ini belum punya transaksi. Setelah dihapus, akun ini tidak bisa dikembalikan."
        confirmTitle="Hapus permanen"
        onConfirm={remove}
        onCancel={() => setConfirming(undefined)}
      />
    </Screen>
  );
}

export default function AccountPage() {
  return <AccountScreen title="Akun">{(account) => <AccountDetail account={account} />}</AccountScreen>;
}
