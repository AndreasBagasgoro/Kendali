import { useState } from 'react';
import { ScrollView } from 'react-native';
import { longDate } from '@/lib/date';
import type { Account, Category } from '@/lib/finance';
import { filterTypes, type HistoryFilter, noFilter, periods } from '@/lib/history-filter';
import { Button } from './button';
import { Calendar } from './calendar';
import { ChipField } from './chip-field';
import { Group, Row } from './list';
import { accountOptions, categoryOptions, type Option, OptionList } from './option-list';
import { Sheet } from './sheet';

interface FilterSheetProps {
  isOpen: boolean;
  filter: HistoryFilter;
  accounts: Account[];
  categories: Category[];
  today: string;
  onApply: (filter: HistoryFilter) => void;
  onClose: () => void;
}

type View = 'filter' | 'from' | 'to' | 'accountId' | 'categoryId';

const titles: Record<View, string | undefined> = {
  filter: 'Filter',
  from: undefined,
  to: undefined,
  accountId: 'Pilih akun',
  categoryId: 'Pilih kategori',
};

const all = (name: string): Option => ({ value: '', name, detail: 'Tanpa filter', icon: 'other' });

/** Isi lembar dibuat ulang setiap dibuka, jadi perubahan yang tidak diterapkan ikut hilang. */
export function FilterSheet({ isOpen, onClose, ...content }: FilterSheetProps) {
  // Pilihan akun, kategori, dan tanggal menggantikan isi lembar, karena iPhone tidak bisa menukar dua lembar.
  const [view, setView] = useState<View>('filter');
  const back = () => setView('filter');
  return (
    <Sheet isOpen={isOpen} title={titles[view]} onClose={view === 'filter' ? onClose : back}>
      <FilterContent {...content} view={view} setView={setView} />
      {view !== 'filter' && <Button variant="secondary" title="Batal" onPress={back} />}
    </Sheet>
  );
}

interface FilterContentProps extends Omit<FilterSheetProps, 'isOpen' | 'onClose'> {
  view: View;
  setView: (view: View) => void;
}

function FilterContent({ filter, accounts, categories, today, onApply, view, setView }: FilterContentProps) {
  const [draft, setDraft] = useState(filter);
  const { period, from, to, type, accountId, categoryId } = draft;
  // Transfer, utang-piutang, dan penyesuaian saldo tidak punya kategori.
  const options = categories.filter((category) => !type || category.type === type);

  function change(changes: Partial<HistoryFilter>) {
    setDraft({ ...draft, ...changes });
    setView('filter');
  }

  function changeType(next: HistoryFilter['type']) {
    const category = categories.find((item) => item.categoryId === categoryId);
    change({ type: next, categoryId: !next || category?.type === next ? categoryId : '' });
  }

  switch (view) {
    case 'from':
      return (
        <Calendar value={from} today={today} onSelect={(date) => change({ from: date, to: date > to ? date : to })} />
      );
    case 'to':
      return (
        <Calendar value={to} today={today} onSelect={(date) => change({ to: date, from: date < from ? date : from })} />
      );
    case 'accountId':
      return (
        <OptionList
          options={[all('Semua akun'), ...accountOptions(accounts)]}
          value={accountId}
          onSelect={(value) => change({ accountId: value })}
        />
      );
    case 'categoryId':
      return (
        <OptionList
          options={[all('Semua kategori'), ...categoryOptions(options)]}
          value={categoryId}
          onSelect={(value) => change({ categoryId: value })}
        />
      );
  }

  return (
    <>
      <ScrollView bounces={false} className="shrink grow-0" contentContainerClassName="gap-4 pb-1">
        <ChipField label="Waktu" options={periods} value={period} onChange={(value) => change({ period: value })} />
        {period === 'custom' && (
          <Group>
            <Row name="Dari tanggal" value={longDate(from, today)} icon="next" onPress={() => setView('from')} />
            <Row name="Sampai tanggal" value={longDate(to, today)} icon="next" onPress={() => setView('to')} />
          </Group>
        )}
        <ChipField label="Jenis" options={filterTypes} value={type} onChange={changeType} />
        <Group>
          <Row
            name="Akun"
            value={accounts.find((account) => account.accountId === accountId)?.name ?? 'Semua'}
            icon="next"
            onPress={() => setView('accountId')}
          />
          {options.length > 0 && (
            <Row
              name="Kategori"
              value={categories.find((category) => category.categoryId === categoryId)?.name ?? 'Semua'}
              icon="next"
              onPress={() => setView('categoryId')}
            />
          )}
        </Group>
      </ScrollView>
      <Button title="Tampilkan" onPress={() => onApply(draft)} />
      <Button variant="secondary" title="Hapus filter" onPress={() => onApply(noFilter(today))} />
    </>
  );
}
