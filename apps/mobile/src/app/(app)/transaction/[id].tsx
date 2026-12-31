import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorMessage } from '@/components/error-message';
import { Group, Row } from '@/components/list';
import { RecordFallback } from '@/components/record-fallback';
import { BackHeader, Screen } from '@/components/screen';
import { TransactionForm, type TransactionValues } from '@/components/transaction-form';
import { longDate } from '@/lib/date';
import { type Account, type Category, deleteTransaction, type Transaction, updateTransaction } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { useAccounts, useCategories, useProfile, useToday, useTransaction } from '@/lib/queries';
import { useAction } from '@/lib/use-form';

function DeleteTransaction({ transactionId }: { transactionId: string }) {
  const router = useRouter();
  const { errors, isBusy, run } = useAction();
  const [isConfirming, setConfirming] = useState(false);

  function remove() {
    setConfirming(false);
    void run(async () => {
      await deleteTransaction(transactionId);
      router.back();
    });
  }

  return (
    <>
      <ErrorMessage message={errors.form} />
      <Button variant="quietDanger" title="Hapus transaksi" busy={isBusy} onPress={() => setConfirming(true)} />
      <ConfirmSheet
        isOpen={isConfirming}
        title="Hapus transaksi ini?"
        message="Saldo akunnya akan dihitung ulang tanpa transaksi ini. Transaksi yang dihapus tidak bisa dikembalikan."
        confirmTitle="Hapus"
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}

/** Transfer selalu diubah dari sisi akun asal, walau dibuka dari akun tujuan. */
function valuesOf(item: Transaction, type: TransactionValues['type']): TransactionValues {
  const counterpart = item.counterpartAccountId ?? '';
  // Hanya transaksi dari utang atau split bill yang tidak punya akun, dan itu tidak dibuka di sini.
  const accountId = item.accountId ?? '';
  const isReceiver = item.type === 'transfer_in';
  return {
    type,
    amount: item.amount,
    accountId: isReceiver ? counterpart : accountId,
    toAccountId: isReceiver ? accountId : counterpart,
    categoryId: item.categoryId ?? '',
    feeAmount: item.feeAmount,
    txDate: item.txDate,
    note: item.note ?? '',
  };
}

interface DetailProps {
  transaction: Transaction;
  accounts: Account[];
  categories: Category[];
  today: string;
}

function TransactionDetail({ transaction, accounts, categories, today }: DetailProps) {
  const router = useRouter();
  const { transactionId, type, accountId, counterpartAccountId } = transaction;

  if (type === 'adjustment_in' || type === 'adjustment_out') {
    const sign = type === 'adjustment_out' ? '-' : '';
    return (
      <Screen header={<BackHeader title="Penyesuaian saldo" />}>
        <Group>
          <Row name="Selisih" value={formatMoney(`${sign}${transaction.amount}`)} />
          <Row name="Akun" value={accounts.find((account) => account.accountId === accountId)?.name ?? 'akun lain'} />
          <Row name="Tanggal" value={longDate(transaction.txDate, today)} />
        </Group>
        <Text className="font-regular text-body text-ink-soft">
          Penyesuaian tidak bisa diubah. Bila keliru, hapus, lalu sesuaikan saldonya lagi.
        </Text>
        <DeleteTransaction transactionId={transactionId} />
      </Screen>
    );
  }

  return (
    <TransactionForm
      title="Ubah transaksi"
      initial={valuesOf(transaction, type === 'income' || type === 'expense' ? type : 'transfer')}
      // Akun arsip hanya boleh dipakai oleh transaksi yang memang sudah ada di sana.
      accounts={accounts.filter(
        (account) => !account.isArchived || [accountId, counterpartAccountId].includes(account.accountId),
      )}
      categories={categories}
      today={today}
      onSave={async (input) => {
        await updateTransaction(transactionId, input);
        router.back();
      }}
    >
      <DeleteTransaction transactionId={transactionId} />
    </TransactionForm>
  );
}

export default function TransactionPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfile();
  const transaction = useTransaction(id);
  const accounts = useAccounts();
  const categories = useCategories();
  const today = useToday();

  const source = transaction.data?.source;
  if (source) {
    const pathname = source.type === 'debt' ? '/debt/[id]' : '/split/[id]';
    return <Redirect href={{ pathname, params: { id: source.id } }} />;
  }
  if (transaction.data && accounts.data && categories.data && today) {
    return (
      <TransactionDetail
        transaction={transaction.data}
        accounts={accounts.data}
        categories={categories.data}
        today={today}
      />
    );
  }

  return <RecordFallback title="Transaksi" record={transaction} others={[profile, accounts, categories]} />;
}
