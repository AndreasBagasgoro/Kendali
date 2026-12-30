import { type TransactionInput, transactionInputSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { longDate } from '@/lib/date';
import type { Account, Category } from '@/lib/finance';
import { addMoney, formatMoney } from '@/lib/money';
import { useForm } from '@/lib/use-form';
import { AmountField } from './amount-field';
import { BalanceField } from './balance-field';
import { Button } from './button';
import { CalendarSheet } from './calendar-sheet';
import { CategoryField } from './category-field';
import { ErrorMessage } from './error-message';
import { Group, Row, TextButton } from './list';
import { PickerSheet } from './picker-sheet';
import { BackHeader, Screen } from './screen';
import { Sheet } from './sheet';
import { FieldError, TextField } from './text-field';

const types = [
  { value: 'expense', label: 'Keluar' },
  { value: 'income', label: 'Masuk' },
  { value: 'transfer', label: 'Transfer' },
];

function TypeField({ value, onChange }: { value: string; onChange: (type: string) => void }) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Jenis transaksi"
      className="flex-row rounded-full border border-white/25 bg-[#0B2B55]/60 p-1"
    >
      {types.map((type) => {
        const isSelected = type.value === value;
        return (
          <Pressable
            key={type.value}
            accessibilityRole="radio"
            accessibilityLabel={type.label}
            accessibilityState={{ checked: isSelected }}
            onPress={() => onChange(type.value)}
            className={`min-h-11 flex-1 items-center justify-center rounded-full ${isSelected ? 'bg-white' : ''}`}
          >
            <Text
              maxFontSizeMultiplier={1.4}
              className={`font-strong text-note ${isSelected ? 'text-ink' : 'text-on-blue'}`}
            >
              {type.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface TransactionValues {
  type: TransactionInput['type'];
  amount: string;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  feeAmount: string;
  txDate: string;
  note: string;
}

interface TransactionFormProps {
  title: string;
  initial: TransactionValues;
  accounts: Account[];
  categories: Category[];
  today: string;
  isNew?: boolean;
  onSave: (input: TransactionInput) => Promise<unknown>;
  children?: ReactNode;
}

type OpenSheet = 'accountId' | 'toAccountId' | 'txDate' | 'feeAmount' | 'note';

export function TransactionForm(props: TransactionFormProps) {
  const { title, accounts, categories, today, isNew = false, onSave, children } = props;
  const router = useRouter();
  const form = useForm(transactionInputSchema, props.initial as Record<keyof TransactionValues, string>, onSave);
  const [sheet, setSheet] = useState<OpenSheet>();
  const { values, errors, change } = form;
  const isTransfer = values.type === 'transfer';
  const close = () => setSheet(undefined);
  const nameOf = (id: string) => accounts.find(({ accountId }) => accountId === id)?.name;
  const from = nameOf(values.accountId);
  const to = nameOf(values.toAccountId);
  const hasFee = /[1-9]/.test(values.feeAmount);
  const fee = form.field('feeAmount');
  const rowErrors = [errors.accountId, errors.toAccountId, errors.feeAmount, errors.txDate, errors.note];

  function selectAccount(accountId: string) {
    const { accountId: oldFrom, toAccountId: oldTo } = values;
    // Memilih akun yang sudah ada di sisi lain menukar keduanya.
    if (sheet === 'toAccountId') {
      change({ toAccountId: accountId, accountId: accountId === oldFrom ? oldTo : oldFrom });
    } else {
      change({ accountId, toAccountId: accountId === oldTo ? oldFrom : oldTo });
    }
    close();
  }

  return (
    <Screen
      isDense
      header={
        <View className="gap-3 pb-4">
          <BackHeader title={title} isTight />
          {isNew && <TypeField value={values.type} onChange={(type) => change({ type, categoryId: '' })} />}
          <AmountField autoFocus={isNew} {...form.field('amount')} />
        </View>
      }
    >
      <ErrorMessage message={errors.form} />
      {!isTransfer && (
        <CategoryField
          {...form.field('categoryId')}
          categories={categories.filter(({ type }) => type === values.type)}
        />
      )}
      {isTransfer && accounts.length < 2 && (
        <View className="flex-row items-center gap-3">
          <Text className="flex-1 font-regular text-body text-ink-soft">Transfer membutuhkan dua akun.</Text>
          <TextButton title="Tambah akun" onPress={() => router.push('/account/new')} />
        </View>
      )}
      <View className="gap-2 py-2">
        <Group>
          <Row
            name={isTransfer ? 'Dari' : 'Akun'}
            value={from ?? 'Pilih'}
            tone={from ? 'plain' : 'action'}
            icon="next"
            onPress={() => setSheet('accountId')}
          />
          {isTransfer && (
            <>
              <Row
                name="Ke"
                value={to ?? 'Pilih'}
                tone={to ? 'plain' : 'action'}
                icon="next"
                onPress={() => setSheet('toAccountId')}
              />
              <Row
                name="Biaya admin"
                value={hasFee ? formatMoney(values.feeAmount) : 'Tambah'}
                tone={hasFee ? 'plain' : 'action'}
                icon="next"
                onPress={() => setSheet('feeAmount')}
              />
            </>
          )}
          <Row name="Tanggal" value={longDate(values.txDate, today)} icon="next" onPress={() => setSheet('txDate')} />
          <Row
            name="Catatan"
            value={values.note.trim() || 'Tambah'}
            tone={values.note.trim() ? 'plain' : 'action'}
            maxLines={2}
            icon="next"
            onPress={() => setSheet('note')}
          />
        </Group>
        {rowErrors.map((message) => message && <FieldError key={message} message={message} />)}
        {isNew && isTransfer && from && to && /[1-9]/.test(values.amount) && (
          <Text className="font-regular text-body text-ink">
            {`Saldo ${from} berkurang ${formatMoney(addMoney([values.amount, values.feeAmount]))} dan ${to} bertambah ${formatMoney(values.amount)}.`}
          </Text>
        )}
      </View>
      <Button title="Simpan" busy={form.isBusy} onPress={form.submit} />
      {children}

      <PickerSheet
        isOpen={sheet === 'accountId' || sheet === 'toAccountId'}
        title={!isTransfer ? 'Pilih akun' : sheet === 'toAccountId' ? 'Transfer ke' : 'Transfer dari'}
        accounts={accounts}
        selectedId={sheet === 'toAccountId' ? values.toAccountId : values.accountId}
        onSelect={selectAccount}
        onClose={close}
      />
      <CalendarSheet
        isOpen={sheet === 'txDate'}
        value={values.txDate}
        today={today}
        onSelect={(txDate) => {
          change({ txDate });
          close();
        }}
        onClose={close}
      />
      <Sheet isOpen={sheet === 'feeAmount'} onClose={close}>
        <BalanceField
          label="Biaya admin"
          hint="Ikut mengurangi saldo akun asal."
          autoFocus
          selectTextOnFocus
          onSubmitEditing={close}
          {...fee}
          onChangeText={(value) => fee.onChangeText(value || '0')}
        />
        <Button title="Selesai" onPress={close} />
      </Sheet>
      <Sheet isOpen={sheet === 'note'} onClose={close}>
        <TextField
          label="Catatan"
          placeholder="Misalnya makan siang"
          autoCapitalize="sentences"
          autoFocus
          maxLength={500}
          returnKeyType="done"
          onSubmitEditing={close}
          {...form.field('note')}
        />
        <Button title="Selesai" onPress={close} />
      </Sheet>
    </Screen>
  );
}
