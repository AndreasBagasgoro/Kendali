import { type CreateDebtInput, createDebtSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { addDays, longDate, monthRange } from '@/lib/date';
import { type Contact, directionNames } from '@/lib/debts';
import type { Account } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { useForm } from '@/lib/use-form';
import { AmountField } from './amount-field';
import { Button } from './button';
import { Calendar } from './calendar';
import { ContactSheet } from './contact-sheet';
import { ErrorMessage } from './error-message';
import { Group, Row, SwitchRow } from './list';
import { accountOptions, OptionList } from './option-list';
import { BackHeader, Screen } from './screen';
import { SegmentField } from './segment-field';
import { Sheet } from './sheet';
import { SummaryPanel } from './summary-panel';
import { FieldError, TextField } from './text-field';

const directions = [
  { value: 'receivable', label: 'Saya meminjamkan' },
  { value: 'payable', label: 'Saya meminjam' },
];

export interface DebtValues {
  direction: string;
  contactId: string;
  amount: string;
  txDate: string;
  /** `null`: utang lama, uangnya sudah berpindah sebelum dicatat. */
  accountId: string | null;
  dueDate: string | null;
  note: string;
  clientRequestId: string;
}

interface DebtFormProps {
  title: string;
  initial: DebtValues;
  contacts: Contact[];
  accounts: Account[];
  today: string;
  isNew?: boolean;
  /** Isian yang tidak bisa diubah: karena sudah dibayar sebagian, atau berasal dari split bill. */
  lock?: 'payments' | 'split';
  onSave: (input: CreateDebtInput) => Promise<unknown>;
}

const lockReasons = {
  payments:
    'Nominal, teman, tanggal, dan akun terkunci karena sudah ada pembayaran. Hapus dulu pembayarannya bila perlu mengubahnya.',
  split: 'Catatan ini dari split bill, jadi di sini hanya jatuh temponya yang bisa diubah.',
};

type OpenSheet = 'contactId' | 'accountId' | 'txDate' | 'dueDate' | 'note';

export function DebtForm(props: DebtFormProps) {
  const { title, initial, contacts, accounts, today, isNew = false, lock, onSave } = props;
  const router = useRouter();
  const form = useForm(createDebtSchema, { ...initial }, onSave);
  const [sheet, setSheet] = useState<OpenSheet>();
  // Akun yang kembali terpilih bila "Catatan lama" dimatikan lagi.
  const [lastAccount, setLastAccount] = useState(initial.accountId ?? accounts[0]?.accountId ?? '');
  const { values, errors, change } = form;
  const { contactId, accountId, amount, txDate, dueDate, note } = values;
  const isReceivable = values.direction === 'receivable';
  const isOld = accountId === null;
  const close = () => setSheet(undefined);
  const contact = contacts.find((item) => item.contactId === contactId)?.name;
  const account = accounts.find((item) => item.accountId === accountId)?.name;
  const edit = (name: OpenSheet) => (lock ? {} : { icon: 'next' as const, onPress: () => setSheet(name) });
  const rowErrors = [errors.contactId, errors.note, errors.txDate, errors.dueDate, errors.accountId];

  function selectAccount(id: string) {
    setLastAccount(id);
    change({ accountId: id });
    close();
  }

  return (
    <Screen
      isDense
      header={
        <View className="gap-3 pb-4">
          <BackHeader title={title} isTight />
          {isNew && (
            <SegmentField
              label="Jenis catatan"
              options={directions}
              value={values.direction}
              onChange={(direction) => change({ direction })}
            />
          )}
          {lock ? (
            <SummaryPanel label={isReceivable ? directionNames.receivable : directionNames.payable} total={amount} />
          ) : (
            <AmountField autoFocus={isNew} {...form.field('amount')} />
          )}
        </View>
      }
    >
      <ErrorMessage message={errors.form} />
      {lock && <Text className="font-regular text-body text-ink-soft">{lockReasons[lock]}</Text>}
      <Group>
        <Row name="Teman" value={contact ?? 'Pilih'} tone={contact ? 'plain' : 'action'} {...edit('contactId')} />
        <Row
          name="Keperluan"
          value={note.trim() || (lock === 'split' ? 'Tidak ada' : 'Tambah')}
          tone={note.trim() || lock === 'split' ? 'plain' : 'action'}
          maxLines={2}
          {...(lock !== 'split' && { icon: 'next', onPress: () => setSheet('note') })}
        />
        <Row name="Tanggal" value={longDate(txDate, today)} {...edit('txDate')} />
        <Row
          name="Jatuh tempo"
          value={dueDate ? longDate(dueDate, today) : 'Tidak ada'}
          icon="next"
          onPress={() => setSheet('dueDate')}
        />
        {!isOld && (
          <Row
            name={isReceivable ? 'Dari akun' : 'Ke akun'}
            value={account ?? 'Pilih'}
            tone={account ? 'plain' : 'action'}
            {...edit('accountId')}
          />
        )}
        {!lock && (
          <SwitchRow
            name="Catatan lama"
            detail="Uangnya sudah berpindah"
            value={isOld}
            onChange={(isOn) => change({ accountId: isOn ? null : lastAccount })}
          />
        )}
      </Group>
      {rowErrors.map((message) => message && <FieldError key={message} message={message} />)}
      {!lock && isOld && (
        <Text className="font-regular text-body text-ink-soft">
          Saldo akun tidak berubah. Pakai ini untuk utang yang terjadi sebelum kamu mencatat di Kendali.
        </Text>
      )}
      {isNew && account && /[1-9]/.test(amount) && (
        <Text className="font-regular text-body text-ink-soft">
          {isReceivable
            ? `Saldo ${account} berkurang ${formatMoney(amount)}. Ini tidak dihitung sebagai pengeluaran.`
            : `Saldo ${account} bertambah ${formatMoney(amount)}. Ini tidak dihitung sebagai pemasukan.`}
        </Text>
      )}
      <View className="pt-2">
        <Button title="Simpan" busy={form.isBusy} onPress={form.submit} />
      </View>

      <ContactSheet
        isOpen={sheet === 'contactId'}
        contacts={contacts}
        value={contactId}
        onSelect={(id) => {
          change({ contactId: id });
          close();
        }}
        onClose={close}
      />
      <Sheet isOpen={sheet === 'accountId'} title="Pilih akun" onClose={close}>
        {accounts.length > 0 ? (
          <OptionList options={accountOptions(accounts)} value={accountId ?? ''} onSelect={selectAccount} />
        ) : (
          <>
            <Text className="font-regular text-body text-ink-soft">Belum ada akun aktif.</Text>
            <Button
              title="Tambah akun"
              onPress={() => {
                close();
                router.push('/account/new');
              }}
            />
          </>
        )}
        <Button variant="secondary" title="Batal" onPress={close} />
      </Sheet>
      <Sheet isOpen={sheet === 'txDate'} onClose={close}>
        <Calendar
          value={txDate}
          today={today}
          onSelect={(date) => {
            change({ txDate: date });
            close();
          }}
        />
        <Button variant="secondary" title="Batal" onPress={close} />
      </Sheet>
      <Sheet isOpen={sheet === 'dueDate'} title="Jatuh tempo" onClose={close}>
        <Calendar
          value={dueDate ?? today}
          today={today}
          min={txDate}
          max={`${Number(today.slice(0, 4)) + 30}-12-31`}
          shortcuts={[
            { label: 'Seminggu lagi', date: addDays(today, 7) },
            { label: 'Akhir bulan ini', date: monthRange(today.slice(0, 7)).to },
          ]}
          onSelect={(date) => {
            change({ dueDate: date });
            close();
          }}
        />
        {dueDate && (
          <Button
            variant="secondary"
            title="Tanpa jatuh tempo"
            onPress={() => {
              change({ dueDate: null });
              close();
            }}
          />
        )}
        <Button variant="secondary" title="Batal" onPress={close} />
      </Sheet>
      <Sheet isOpen={sheet === 'note'} onClose={close}>
        <TextField
          label="Keperluan"
          placeholder="Misalnya bensin"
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
