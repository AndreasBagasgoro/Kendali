import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { Group, ItemRow, Row, SectionTitle } from '@/components/list';
import { RecordFallback } from '@/components/record-fallback';
import { BackHeader, Screen } from '@/components/screen';
import { SummaryPanel } from '@/components/summary-panel';
import { longDate } from '@/lib/date';
import type { Share, Split } from '@/lib/debts';
import type { Account, Category } from '@/lib/finance';
import { formatMoney, isZero, subtractMoney } from '@/lib/money';
import { useAccounts, useCategories, useProfile, useSplit, useToday } from '@/lib/queries';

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
  const { title, total, txDate, categoryId, payer, shares } = split;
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
