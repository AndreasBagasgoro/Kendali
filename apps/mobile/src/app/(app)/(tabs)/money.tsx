import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { accountTypeLooks } from '@/components/account-type-field';
import { Button } from '@/components/button';
import { Group, ItemRow, Row, SectionTitle } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { GlassPanel, Screen } from '@/components/screen';
import { TransactionList } from '@/components/transaction-list';
import { addMoney, formatMoney } from '@/lib/money';
import {
  useAccounts,
  useCategories,
  useMonthSummary,
  useProfile,
  useTransactions,
} from '@/lib/queries';

function MonthTotal({ label, amount }: { label: string; amount: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${formatMoney(amount)}`} className="min-w-[45%] flex-1">
      <Text className="font-regular text-note text-on-blue">{label}</Text>
      <Text className="font-strong text-note text-on-blue">{formatMoney(amount)}</Text>
    </View>
  );
}

export default function Money() {
  const router = useRouter();
  const profile = useProfile();
  const accounts = useAccounts();
  const categories = useCategories();
  const transactions = useTransactions({ limit: 5 });
  const summary = useMonthSummary();

  const title = (
    <Text accessibilityRole="header" className="font-display text-title text-on-blue">
      Uang
    </Text>
  );

  if (!accounts.data || !categories.data || !transactions.data || !summary.data) {
    return (
      <Screen hasTabBar header={<View className="pb-6">{title}</View>}>
        <LoadState queries={[profile, accounts, categories, transactions, summary]} />
      </Screen>
    );
  }

  const active = accounts.data.filter((account) => !account.isArchived);
  const archivedCount = accounts.data.length - active.length;
  const isNew = accounts.data.length === 0;
  const total = formatMoney(addMoney(active.map((account) => account.currentBalance)));
  const addAccount = () => router.push('/account/new');

  return (
    <Screen
      hasTabBar
      isDense={!isNew}
      header={
        <View className="gap-3 pb-5">
          {title}
          <GlassPanel isCompact>
            <Text className="font-strong text-body text-on-blue">Total saldo</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} className="font-display text-title text-on-blue">
              {total}
            </Text>
            {!isNew && (
              <View className="mt-3 flex-row flex-wrap gap-2">
                <MonthTotal label="Masuk bulan ini" amount={summary.data.income} />
                <MonthTotal label="Keluar bulan ini" amount={summary.data.expense} />
              </View>
            )}
          </GlassPanel>
        </View>
      }
    >
      {isNew ? (
        <>
          <Text accessibilityRole="header" className="font-strong text-heading text-ink">
            Mulai dengan akun pertamamu
          </Text>
          <Text className="font-regular text-body text-ink-soft">
            Akun adalah tempat uangmu disimpan, misalnya rekening bank, dompet digital, atau uang tunai.
          </Text>
          <Button title="Tambah akun" onPress={addAccount} />
        </>
      ) : (
        <>
          <View>
            <SectionTitle title="Akun" action="Tambah" actionLabel="Tambah akun" onAction={addAccount} />
            {active.length === 0 && (
              <Text className="font-regular text-body text-ink-soft">Semua akunmu sedang diarsipkan.</Text>
            )}
            {active.map((account) => (
              <ItemRow
                key={account.accountId}
                icon={accountTypeLooks[account.type].icon}
                name={account.name}
                detail={accountTypeLooks[account.type].label}
                amount={formatMoney(account.currentBalance)}
                onPress={() => router.push({ pathname: '/account/[id]', params: { id: account.accountId } })}
              />
            ))}
          </View>
          {archivedCount > 0 && (
            <Group>
              <Row
                name="Akun diarsipkan"
                value={String(archivedCount)}
                icon="next"
                onPress={() => router.push('/account/archived')}
              />
            </Group>
          )}
          <View>
            <SectionTitle
              title="Transaksi terakhir"
              action={transactions.data.items.length > 0 ? 'Lihat semua' : undefined}
              actionLabel="Lihat semua transaksi"
              onAction={() => router.push('/transactions')}
            />
            <TransactionList
              transactions={transactions.data.items}
              accounts={accounts.data}
              categories={categories.data}
            />
          </View>
        </>
      )}
    </Screen>
  );
}
