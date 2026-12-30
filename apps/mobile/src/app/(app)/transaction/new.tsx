import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/components/button';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { TransactionForm } from '@/components/transaction-form';
import { createTransaction } from '@/lib/finance';
import { useAccounts, useCategories, useLastAccount, useProfile, useToday } from '@/lib/queries';
import { newRequestId } from '@/lib/save';

const title = 'Catat transaksi';

export default function NewTransaction() {
  const router = useRouter();
  const profile = useProfile();
  const accounts = useAccounts();
  const categories = useCategories();
  const lastAccount = useLastAccount();
  const today = useToday();
  // Satu kode untuk satu layar, supaya menekan Simpan lagi tidak mencatat dua kali.
  const [requestId] = useState(newRequestId);

  if (!accounts.data || !categories.data || lastAccount.data === undefined || !today) {
    return (
      <Screen header={<BackHeader title={title} />}>
        <LoadState queries={[profile, accounts, categories]} />
      </Screen>
    );
  }

  const active = accounts.data.filter((account) => !account.isArchived);
  if (active.length === 0) {
    return (
      <Screen header={<BackHeader title={title} />}>
        <Text accessibilityRole="header" className="font-strong text-heading text-ink">
          Buat akun dulu
        </Text>
        <Text className="font-regular text-body text-ink-soft">
          Setiap transaksi dicatat di sebuah akun, misalnya rekening bank, dompet digital, atau uang tunai.
        </Text>
        <Button title="Tambah akun" onPress={() => router.push('/account/new')} />
      </Screen>
    );
  }

  const account = active.find(({ accountId }) => accountId === lastAccount.data) ?? active[0];
  return (
    <TransactionForm
      isNew
      title={title}
      initial={{
        type: 'expense',
        amount: '',
        accountId: account.accountId,
        toAccountId: '',
        categoryId: '',
        feeAmount: '0',
        txDate: today,
        note: '',
      }}
      accounts={active}
      categories={categories.data}
      today={today}
      onSave={async (input) => {
        await createTransaction(input, requestId);
        router.dismissTo('/money');
      }}
    />
  );
}
