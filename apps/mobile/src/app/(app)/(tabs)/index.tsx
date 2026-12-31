import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { HabitRow } from '@/components/habit-row';
import { AccountInvitation, HabitInvitation } from '@/components/invitation';
import { SectionTitle } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { OfflineNotice } from '@/components/offline-notice';
import { GlassPanel, Screen } from '@/components/screen';
import { TransactionList } from '@/components/transaction-list';
import { weekdayDate } from '@/lib/date';
import type { Habit } from '@/lib/habits';
import { addMoney, formatMoney } from '@/lib/money';
import {
  useAccounts,
  useCategories,
  useDaySummary,
  useDayTransactions,
  useHabits,
  useProfile,
  useRetry,
  useToday,
} from '@/lib/queries';
import { useSession } from '@/stores/session';

const emptyText = 'font-regular text-body text-ink-soft';

function BalancePanel() {
  const accounts = useAccounts();
  const summary = useDaySummary();
  const active = accounts.data?.filter((account) => !account.isArchived);
  const spent = summary.data && formatMoney(summary.data.expense);
  return (
    <GlassPanel isCompact>
      <Text className="font-strong text-body text-on-blue">Total saldo</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} className="font-display text-title text-on-blue">
        {active ? formatMoney(addMoney(active.map((account) => account.currentBalance))) : '–'}
      </Text>
      {accounts.data?.length !== 0 && (
        <View accessible accessibilityLabel={`Belanja hari ini, ${spent ?? 'belum dimuat'}`} className="mt-3">
          <Text className="font-regular text-note text-on-blue">Belanja hari ini</Text>
          <Text className="font-strong text-note text-on-blue">{spent ?? '–'}</Text>
        </View>
      )}
    </GlassPanel>
  );
}

const progressText = ({ streak, week }: Habit) =>
  week ? `${week.done} dari ${week.target} minggu ini` : `Streak ${streak.count} hari`;

/** "1 dari 3 selesai". Yang dilewati tidak ikut dihitung. */
function DoneCount({ due }: { due: Habit[] }) {
  const counted = due.filter((habit) => habit.today.status !== 'skipped');
  const done = counted.filter((habit) => habit.today.status === 'done').length;
  if (counted.length === 0) return null;
  const isAllDone = done === counted.length;
  return (
    <Text className={`text-note ${isAllDone ? 'font-strong text-income' : 'font-regular text-ink-soft'}`}>
      {isAllDone ? 'Semua selesai' : `${done} dari ${counted.length} selesai`}
    </Text>
  );
}

function TodayHabits({ today }: { today: string }) {
  const router = useRouter();
  const habits = useHabits();
  const accounts = useAccounts();
  const active = habits.data?.filter((habit) => !habit.isArchived) ?? [];
  const due = active.filter((habit) => habit.today.isDue);

  // Pengguna yang benar-benar baru: kedua ajakan ditulis lengkap.
  if (habits.data?.length === 0 && accounts.data?.length === 0) return <HabitInvitation isSecondary />;
  return (
    <View>
      <View className="min-h-11 flex-row items-center gap-3">
        <Text accessibilityRole="header" className="flex-1 font-strong text-heading text-ink">
          Habit hari ini
        </Text>
        <DoneCount due={due} />
      </View>
      {!habits.data ? (
        <View className="gap-3">
          <LoadState queries={[habits]} message="Habit belum bisa dimuat." />
        </View>
      ) : habits.data.length === 0 ? (
        <View className="gap-3">
          <Text className={emptyText}>
            Mulai dengan satu habit kecil, misalnya jalan pagi atau membaca 10 halaman.
          </Text>
          <Button variant="secondary" title="Tambah habit" onPress={() => router.push('/habit/new')} />
        </View>
      ) : due.length === 0 ? (
        <Text className={emptyText}>
          {active.length === 0 ? 'Semua habitmu sedang diarsipkan.' : 'Tidak ada habit yang dijadwalkan hari ini.'}
        </Text>
      ) : (
        due.map((habit) => (
          <HabitRow key={habit.habitId} habit={habit} today={today} detail={progressText(habit)} />
        ))
      )}
    </View>
  );
}

function TodayTransactions() {
  const router = useRouter();
  const accounts = useAccounts();
  const categories = useCategories();
  const transactions = useDayTransactions();
  const summary = useDaySummary();
  const isLoaded = accounts.data && categories.data && transactions.data && summary.data;
  return (
    <View>
      <SectionTitle
        title="Transaksi hari ini"
        action={isLoaded ? 'Lihat semua' : undefined}
        actionLabel="Lihat semua transaksi"
        onAction={() => router.push('/transactions')}
      />
      {!isLoaded ? (
        <View className="gap-3">
          <LoadState
            queries={[accounts, categories, transactions, summary]}
            message="Data uang belum bisa dimuat."
          />
        </View>
      ) : transactions.data.items.length === 0 ? (
        <Text className={emptyText}>Belum ada transaksi hari ini.</Text>
      ) : (
        <TransactionList
          transactions={transactions.data.items}
          accounts={accounts.data}
          categories={categories.data}
        />
      )}
    </View>
  );
}

export default function Today() {
  const isOffline = useSession((session) => session.status === 'offline');
  const { data: profile, isError } = useProfile();
  const { isRetrying, retry } = useRetry();
  const accounts = useAccounts();
  const today = useToday();

  if (!profile && (isOffline || isError || isRetrying)) {
    return (
      <Screen
        hasTabBar
        header={
          <View className="gap-6 pb-9 pt-4">
            <Text accessibilityRole="header" className="font-display text-title text-on-blue">
              Hari ini
            </Text>
            <OfflineNotice />
          </View>
        }
      >
        <Text className="mb-1 font-strong text-heading text-ink">
          Kamu tetap masuk. Datamu muncul lagi setelah terhubung.
        </Text>
        <Button title="Coba lagi" busy={isRetrying} onPress={retry} />
      </Screen>
    );
  }

  const isNew = accounts.data?.length === 0;
  return (
    <Screen
      hasTabBar
      isDense={!isNew}
      header={
        <View className="pb-5">
          <Text className="font-regular text-note text-on-blue-soft">{today ? weekdayDate(today) : ' '}</Text>
          <Text accessibilityRole="header" className="mb-3 font-display text-title text-on-blue">
            {profile?.name ?? ' '}
          </Text>
          <BalancePanel />
        </View>
      }
    >
      {today && (
        <>
          {isNew && <AccountInvitation />}
          <TodayHabits today={today} />
          {!isNew && <TodayTransactions />}
        </>
      )}
    </Screen>
  );
}
