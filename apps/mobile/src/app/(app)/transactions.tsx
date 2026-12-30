import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/button';
import { FilterSheet } from '@/components/filter-sheet';
import { Icon } from '@/components/icons';
import { TextButton } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { BackHeader, ListScreen, Screen } from '@/components/screen';
import { TransactionRow } from '@/components/transaction-list';
import { dayTitle } from '@/lib/date';
import type { Account, Category, Transaction } from '@/lib/finance';
import { activeFilters, type HistoryFilter, noFilter, toQuery } from '@/lib/history-filter';
import { useAccounts, useCategories, useHistory, useProfile, useToday } from '@/lib/queries';

/** Transaksi sudah urut dari yang terbaru, jadi cukup dipotong setiap tanggalnya berganti. */
function groupByDay(items: Transaction[], today: string) {
  const days: { date: string; title: string; data: Transaction[] }[] = [];
  for (const item of items) {
    const last = days.at(-1);
    if (last?.date === item.txDate) last.data.push(item);
    else days.push({ date: item.txDate, title: dayTitle(item.txDate, today), data: [item] });
  }
  return days;
}

interface HistoryProps {
  accounts: Account[];
  categories: Category[];
  today: string;
  initial: HistoryFilter;
}

function History({ accounts, categories, today, initial }: HistoryProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState(initial);
  const [isFiltering, setFiltering] = useState(false);
  const { history, loadMore } = useHistory(toQuery(filter, today));
  const items = history.data?.pages.flatMap((page) => page.items);
  const active = activeFilters(filter, today, accounts, categories);
  const isNew = items?.length === 0 && active.length === 0;
  const clear = () => setFilter(noFilter(today));

  return (
    <ListScreen header={<BackHeader title="Riwayat" />}>
      <SectionList
        testID="daftar-riwayat"
        sections={items ? groupByDay(items, today) : []}
        keyExtractor={(item) => item.transactionId}
        renderItem={({ item }) => <TransactionRow item={item} accounts={accounts} categories={categories} />}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" className="pb-1 pt-3 font-strong text-body text-ink">
            {section.title}
          </Text>
        )}
        stickySectionHeadersEnabled={false}
        initialNumToRender={15}
        onEndReachedThreshold={0.5}
        onEndReached={() => void loadMore()}
        contentContainerStyle={{ flexGrow: 1, padding: 20, paddingBottom: insets.bottom + 28 }}
        ListHeaderComponent={
          isNew ? undefined : (
            <View className="flex-row flex-wrap gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Filter"
                onPress={() => setFiltering(true)}
                className="min-h-11 flex-row items-center gap-1.5 rounded-full border border-line bg-white/70 py-1 pl-3 pr-4 active:opacity-80"
              >
                <Icon name="filter" color="#0F2544" />
                <Text className="font-strong text-note text-ink">Filter</Text>
              </Pressable>
              {active.map(({ label, without }) => (
                <Pressable
                  key={Object.keys(without)[0]}
                  accessibilityRole="button"
                  accessibilityLabel={`Hapus filter ${label}`}
                  onPress={() => setFilter({ ...filter, ...without })}
                  className="min-h-11 flex-row items-center gap-1 rounded-full border border-link bg-link py-1 pl-4 pr-3 active:opacity-80"
                >
                  <Text className="shrink font-strong text-note text-white">{label}</Text>
                  <Icon name="close" color="#FFFFFF" size={20} />
                </Pressable>
              ))}
            </View>
          )
        }
        ListEmptyComponent={
          <View className="gap-3 pt-3">
            {!items ? (
              <LoadState queries={[history]} />
            ) : isNew ? (
              <>
                <Text accessibilityRole="header" className="font-strong text-heading text-ink">
                  Belum ada transaksi
                </Text>
                <Text className="font-regular text-body text-ink-soft">
                  Pengeluaran, pemasukan, dan transfer yang kamu catat akan muncul di sini.
                </Text>
                <Button title="Catat transaksi" onPress={() => router.push('/transaction/new')} />
              </>
            ) : (
              <>
                <Text accessibilityRole="header" className="font-strong text-heading text-ink">
                  Tidak ada transaksi yang cocok
                </Text>
                <Text className="font-regular text-body text-ink-soft">
                  Hapus salah satu filter untuk melihat lebih banyak transaksi.
                </Text>
                <Button variant="secondary" title="Hapus semua filter" onPress={clear} />
              </>
            )}
          </View>
        }
        ListFooterComponent={
          history.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel="Memuat transaksi berikutnya" color="#1F3C9A" className="py-4" />
          ) : history.isFetchNextPageError ? (
            <View className="flex-row items-center gap-3 pt-2">
              <Text className="flex-1 font-regular text-body text-ink-soft">Transaksi berikutnya gagal dimuat.</Text>
              <TextButton title="Coba lagi" onPress={() => void history.fetchNextPage()} />
            </View>
          ) : undefined
        }
      />
      <FilterSheet
        isOpen={isFiltering}
        filter={filter}
        accounts={accounts}
        categories={categories}
        today={today}
        onApply={(next) => {
          setFilter(next);
          setFiltering(false);
        }}
        onClose={() => setFiltering(false)}
      />
    </ListScreen>
  );
}

export default function HistoryPage() {
  const { accountId = '' } = useLocalSearchParams<{ accountId?: string }>();
  const profile = useProfile();
  const accounts = useAccounts();
  const categories = useCategories();
  const today = useToday();

  if (!accounts.data || !categories.data || !today) {
    return (
      <Screen header={<BackHeader title="Riwayat" />}>
        <LoadState queries={[profile, accounts, categories]} />
      </Screen>
    );
  }
  return (
    <History
      accounts={accounts.data}
      categories={categories.data}
      today={today}
      initial={{ ...noFilter(today), accountId }}
    />
  );
}
