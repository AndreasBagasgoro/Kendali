import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { accountTypeLooks } from '@/components/account-type-field';
import { AccountInvitation } from '@/components/invitation';
import { Group, ItemRow, Row, SectionTitle } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { Screen } from '@/components/screen';
import { SummaryPanel } from '@/components/summary-panel';
import { TransactionList } from '@/components/transaction-list';
import { addMoney, formatMoney, isZero } from '@/lib/money';
import {
  useAccounts,
  useCategories,
  useContacts,
  useMonthSummary,
  useProfile,
  useTransactions,
} from '@/lib/queries';

function DebtSection() {
  const router = useRouter();
  const contacts = useContacts();
  const isNew = contacts.data?.length === 0;
  const open = () => router.push('/debts');
  const receivable = addMoney(contacts.data?.map((contact) => contact.receivable) ?? []);
  const payable = addMoney(contacts.data?.map((contact) => contact.payable) ?? []);
  return (
    <View>
      <SectionTitle
        title="Utang-piutang"
        action={contacts.data && (isNew ? 'Catat' : 'Lihat semua')}
        actionLabel={isNew ? 'Catat utang-piutang' : 'Lihat semua utang-piutang'}
        onAction={isNew ? () => router.push('/debt/new') : open}
      />
      {!contacts.data ? (
        <View className="gap-3">
          <LoadState queries={[contacts]} message="Utang-piutang belum bisa dimuat." />
        </View>
      ) : isZero(receivable) && isZero(payable) ? (
        <Text className="font-regular text-body text-ink-soft">Belum ada utang atau piutang yang perlu dilunasi.</Text>
      ) : (
        <Group>
          <Row name="Piutang" value={formatMoney(receivable)} icon="next" onPress={open} />
          <Row name="Utang" value={formatMoney(payable)} icon="next" onPress={open} />
        </Group>
      )}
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
  const total = addMoney(active.map((account) => account.currentBalance));
  const addAccount = () => router.push('/account/new');

  return (
    <Screen
      hasTabBar
      isDense={!isNew}
      header={
        <View className="gap-3 pb-5">
          {title}
          <SummaryPanel
            label="Total saldo"
            total={total}
            figures={
              isNew
                ? []
                : [
                    { label: 'Masuk bulan ini', amount: summary.data.income },
                    { label: 'Keluar bulan ini', amount: summary.data.expense },
                  ]
            }
          />
        </View>
      }
    >
      {isNew ? (
        <AccountInvitation />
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
          <DebtSection />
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
