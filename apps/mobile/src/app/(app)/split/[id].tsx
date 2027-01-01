import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorMessage } from '@/components/error-message';
import { Group, ItemRow, Row, SectionTitle } from '@/components/list';
import { Notice } from '@/components/notice';
import { RecordFallback } from '@/components/record-fallback';
import { BackHeader, Screen } from '@/components/screen';
import { SummaryPanel } from '@/components/summary-panel';
import { longDate } from '@/lib/date';
import { deleteSplit, type Share, type Split } from '@/lib/debts';
import type { Account, Category } from '@/lib/finance';
import { formatMoney, isZero, subtractMoney } from '@/lib/money';
import { useAccounts, useCategories, useProfile, useSplit, useToday } from '@/lib/queries';
import { useAction } from '@/lib/use-form';

/** Bagian satu orang. Yang berutang bisa ditekan untuk membuka utangnya. */
function ShareRow({ share, payer }: { share: Share; payer?: Share }) {
  const router = useRouter();
  const { contactId, amount, debtId, remaining } = share;
  const name = share.name ?? 'Kamu';

  if (!debtId || remaining === null) {
    const isPayer = payer ? contactId === payer.contactId : contactId === null;
    const detail = isPayer ? 'Pembayar' : `Urusan ${name} dan ${payer?.name}`;
    return <ItemRow person={name} name={name} detail={detail} amount={formatMoney(amount)} />;
  }
  const paid = subtractMoney(amount, remaining);
  const isPaid = isZero(remaining);
  return (
    <ItemRow
      person={name}
      name={name}
      detail={isPaid ? 'Lunas' : isZero(paid) ? 'Belum lunas' : `Sudah dibayar ${formatMoney(paid)}`}
      amount={formatMoney(isPaid ? amount : remaining)}
      amountDetail={isPaid ? undefined : 'sisa'}
      onPress={() => router.push({ pathname: '/debt/[id]', params: { id: debtId } })}
    />
  );
}

interface SplitViewProps {
  split: Split;
  accounts: Account[];
  categories: Category[];
  today: string;
}

function SplitView({ split, accounts, categories, today }: SplitViewProps) {
  const router = useRouter();
  const { errors, isBusy, run } = useAction();
  const [isDeleting, setDeleting] = useState(false);
  const { splitBillId, title, total, txDate, categoryId, payer, shares, hasPayments } = split;
  // Kosong bila pengguna sendiri yang membayar.
  const friend = 'contactId' in payer ? shares.find((share) => share.contactId === payer.contactId) : undefined;
  const account = 'accountId' in payer && accounts.find((item) => item.accountId === payer.accountId);
  const category = categories.find((item) => item.categoryId === categoryId);
  return (
    <Screen
      isDense
      header={
        <View className="pb-5">
          <BackHeader title={title} isTight />
          <SummaryPanel
            label="Total tagihan"
            total={total}
            figures={[
              { label: 'Dibayar oleh', text: friend?.name ?? `Kamu, dari ${account ? account.name : 'akun lain'}` },
              { label: 'Tanggal', text: longDate(txDate, today) },
            ]}
          />
        </View>
      }
    >
      <ErrorMessage message={errors.form} />
      <View>
        <SectionTitle title="Pembagian" />
        {shares.map((share) => (
          <ShareRow key={share.contactId ?? 'saya'} share={share} payer={friend} />
        ))}
      </View>
      {categoryId && (
        <Group>
          <Row name="Kategori" value={category?.name ?? 'Kategori lain'} />
        </Group>
      )}
      {hasPayments ? (
        <Notice message="Sudah ada yang membayar. Hapus dulu pembayarannya untuk mengubah atau menghapus split bill ini." />
      ) : (
        <View className="gap-1 pt-2">
          <Button
            variant="secondary"
            title="Ubah split bill"
            onPress={() => router.push({ pathname: '/split/[id]/edit', params: { id: splitBillId } })}
          />
          <Button variant="quietDanger" title="Hapus split bill" busy={isBusy} onPress={() => setDeleting(true)} />
        </View>
      )}
      <ConfirmSheet
        isOpen={isDeleting}
        title="Hapus split bill ini?"
        message={
          friend
            ? `Pengeluaran dan utangmu ke ${friend.name} dari split bill ini ikut dihapus. Saldo akun tidak berubah.`
            : `Pengeluaran dan piutang dari split bill ini ikut dihapus, dan saldo ${account ? account.name : 'akunnya'} kembali bertambah ${formatMoney(total)}.`
        }
        confirmTitle="Hapus"
        onConfirm={() => {
          setDeleting(false);
          void run(async () => {
            await deleteSplit(splitBillId);
            router.back();
          });
        }}
        onCancel={() => setDeleting(false)}
      />
    </Screen>
  );
}

export default function SplitPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfile();
  const split = useSplit(id);
  const accounts = useAccounts();
  const categories = useCategories();
  const today = useToday();
  if (split.data && accounts.data && categories.data && today) {
    return <SplitView split={split.data} accounts={accounts.data} categories={categories.data} today={today} />;
  }
  return <RecordFallback title="Split bill" record={split} others={[profile, accounts, categories]} />;
}
