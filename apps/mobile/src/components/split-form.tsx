import type { CreateSplitInput } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { longDate } from '@/lib/date';
import type { Contact } from '@/lib/debts';
import type { Account, Category } from '@/lib/finance';
import { addMoney, formatMoney, isZero, subtractMoney } from '@/lib/money';
import { isJoining, ME, sharesOf, splitFormSchema, type SplitValues } from '@/lib/split';
import { useForm } from '@/lib/use-form';
import { AccountSheet } from './account-sheet';
import { AmountField } from './amount-field';
import { Button } from './button';
import { Calendar } from './calendar';
import { ChipField } from './chip-field';
import { ContactSheet } from './contact-sheet';
import { ErrorMessage } from './error-message';
import { Group, ItemRow, Row, SectionTitle } from './list';
import { Notice } from './notice';
import { categoryOptions, OptionList } from './option-list';
import { BackHeader, Screen } from './screen';
import { ShareField } from './share-field';
import { Sheet } from './sheet';
import { FieldError, TextField } from './text-field';

const modes = [
  { value: 'even', label: 'Bagi rata' },
  { value: 'custom', label: 'Atur nominal' },
];

interface SplitFormProps {
  title: string;
  initial: SplitValues;
  contacts: Contact[];
  accounts: Account[];
  categories: Category[];
  today: string;
  isNew?: boolean;
  onSave: (input: CreateSplitInput) => Promise<unknown>;
}

type OpenSheet = 'title' | 'payerId' | 'accountId' | 'categoryId' | 'txDate' | 'people';

export function SplitForm(props: SplitFormProps) {
  const { title, contacts, accounts, today, isNew = false, onSave } = props;
  const router = useRouter();
  const categories = props.categories.filter(({ type }) => type === 'expense');
  const schema = useMemo(() => splitFormSchema(props.categories), [props.categories]);
  const form = useForm(schema, { ...props.initial }, onSave);
  const [sheet, setSheet] = useState<OpenSheet>();
  const close = () => setSheet(undefined);
  const { values, errors, change } = form;
  const { total, txDate, payerId, people } = values;
  const nameOf = (contactId: string) => contacts.find((contact) => contact.contactId === contactId)?.name ?? '';
  const payer = payerId && nameOf(payerId);
  const account = accounts.find(({ accountId }) => accountId === values.accountId)?.name;
  const category = categories.find(({ categoryId }) => categoryId === values.categoryId)?.name;
  const isIn = isJoining(values);
  const purpose = values.title.trim() || (isIn && category);

  const shares = sharesOf(values);
  const mine = shares?.[0].amount ?? '0';
  const hasFriends = people.friendIds.length > 0;
  const hasTotal = !isZero(total || '0');
  const difference = subtractMoney(total || '0', addMoney((shares ?? []).map(({ amount }) => amount)));
  const isUneven = hasFriends && hasTotal && !people.isEven && !isZero(difference);
  const rowErrors = [errors.title, errors.accountId, errors.categoryId, errors.txDate];

  const changePeople = (changes: Partial<SplitValues['people']>) =>
    change((current) => ({ people: { ...current.people, ...changes } }));

  function setEven(isEven: boolean) {
    if (isEven === people.isEven) return;
    // Mulai dari pembagian rata, supaya cukup mengubah yang berbeda.
    const amounts = Object.fromEntries((shares ?? []).map(({ personId, amount }) => [personId, amount]));
    changePeople(isEven ? { isEven } : { isEven, amounts });
  }

  function toggleFriend(contactId: string) {
    // Teman baru ditambahkan setelah server menjawab; isian lain bisa sudah berubah sejak itu.
    change(({ payerId: currentPayer, people: current }) => {
      const { [contactId]: _removed, ...amounts } = current.amounts;
      const isIncluded = current.friendIds.includes(contactId);
      const friendIds = isIncluded
        ? current.friendIds.filter((id) => id !== contactId)
        : [...current.friendIds, contactId];
      return { payerId: contactId === currentPayer ? '' : currentPayer, people: { ...current, amounts, friendIds } };
    });
  }

  /** Teman yang membayar selalu ikut dalam pembagian. */
  function selectPayer(contactId: string) {
    const isIncluded = !contactId || people.friendIds.includes(contactId);
    const friendIds = isIncluded ? people.friendIds : [...people.friendIds, contactId];
    change({ payerId: contactId, accountId: values.accountId, people: { ...people, friendIds } });
    close();
  }

  function roleOf(personId: string): string {
    if (personId === payerId) return 'Pembayar';
    if (!payerId) return 'Berutang padamu';
    return personId === ME ? `Berutang ke ${payer}` : `Urusan ${nameOf(personId)} dan ${payer}`;
  }

  function result(): string {
    if (payer) return `Pengeluaranmu ${formatMoney(mine)}, jadi utang ke ${payer}. Saldo akun tidak berubah.`;
    const lent = `${formatMoney(subtractMoney(total, mine))} jadi piutang.`;
    return isZero(mine) ? `${lent} Tidak ada pengeluaranmu.` : `Pengeluaranmu ${formatMoney(mine)}. ${lent}`;
  }

  return (
    <Screen
      isDense
      header={
        <View className="gap-3 pb-4">
          <BackHeader title={title} isTight />
          <AmountField label="Total tagihan" autoFocus={isNew} {...form.field('total')} />
        </View>
      }
    >
      <ErrorMessage message={errors.form} />
      <Group>
        <Row
          name="Keperluan"
          value={purpose || 'Tambah'}
          tone={purpose ? 'plain' : 'action'}
          maxLines={2}
          icon="next"
          onPress={() => setSheet('title')}
        />
        <Row name="Dibayar oleh" value={payer || 'Saya'} icon="next" onPress={() => setSheet('payerId')} />
        {!payerId && (
          <Row
            name="Dari akun"
            value={account ?? 'Pilih'}
            tone={account ? 'plain' : 'action'}
            icon="next"
            onPress={() => setSheet('accountId')}
          />
        )}
        {isIn && (
          <Row
            name="Kategori"
            value={category ?? 'Pilih'}
            tone={category ? 'plain' : 'action'}
            icon="next"
            onPress={() => setSheet('categoryId')}
          />
        )}
        <Row name="Tanggal" value={longDate(txDate, today)} icon="next" onPress={() => setSheet('txDate')} />
      </Group>
      {rowErrors.map((message) => message && <FieldError key={message} message={message} />)}

      <View className="gap-2">
        <SectionTitle title="Pembagian" action="Pilih teman" onAction={() => setSheet('people')} />
        {errors.people && <FieldError message={errors.people} />}
        {hasFriends ? (
          <>
            <ChipField
              label="Cara membagi"
              isLabelHidden
              options={modes}
              value={people.isEven ? 'even' : 'custom'}
              onChange={(mode) => setEven(mode === 'even')}
            />
            <View>
              {[ME, ...people.friendIds].map((personId, index) => (
                <ShareField
                  // Dibuat ulang saat cara membagi berganti, karena isiannya menyimpan teksnya sendiri.
                  key={`${personId}-${people.isEven}`}
                  friend={personId ? nameOf(personId) : undefined}
                  detail={roleOf(personId)}
                  amount={people.isEven ? (shares?.[index].amount ?? '') : (people.amounts[personId] ?? '')}
                  onChange={
                    people.isEven
                      ? undefined
                      : (amount) => changePeople({ amounts: { ...people.amounts, [personId]: amount } })
                  }
                />
              ))}
            </View>
          </>
        ) : (
          <Text className="font-regular text-body text-ink-soft">
            Pilih teman yang ikut. Bagianmu sendiri sudah termasuk.
          </Text>
        )}
      </View>
      {isUneven && (
        <Notice
          message={
            difference.startsWith('-')
              ? `Lebih ${formatMoney(difference.slice(1))} dari total tagihan.`
              : `Masih kurang ${formatMoney(difference)} dari total tagihan.`
          }
        />
      )}
      {hasFriends && hasTotal && shares && !isUneven && (isIn || !payer) && (
        <Text className="font-regular text-body text-ink-soft">{result()}</Text>
      )}
      <View className="pt-2">
        <Button title="Simpan split bill" busy={form.isBusy} isDisabled={isUneven} onPress={form.submit} />
      </View>

      <Sheet isOpen={sheet === 'title'} onClose={close}>
        <TextField
          label="Keperluan"
          placeholder="Misalnya makan malam"
          hint={isIn ? 'Bila dikosongkan, nama kategorinya yang dipakai.' : undefined}
          autoCapitalize="sentences"
          autoFocus
          maxLength={100}
          returnKeyType="done"
          onSubmitEditing={close}
          {...form.field('title')}
        />
        <Button title="Selesai" onPress={close} />
      </Sheet>
      <Sheet isOpen={sheet === 'payerId'} title="Dibayar oleh" onClose={close}>
        <ScrollView bounces={false} className="shrink grow-0">
          <ItemRow
            person="Saya"
            name="Saya"
            detail={payerId ? 'Dari akunmu' : 'Dipilih'}
            isSelected={!payerId}
            onPress={() => selectPayer('')}
          />
          {contacts.map(({ contactId, name }) => (
            <ItemRow
              key={contactId}
              person={name}
              name={name}
              detail={contactId === payerId ? 'Dipilih' : 'Bagianmu jadi utang'}
              isSelected={contactId === payerId}
              onPress={() => selectPayer(contactId)}
            />
          ))}
        </ScrollView>
        <Button variant="secondary" title="Batal" onPress={close} />
      </Sheet>
      <AccountSheet
        isOpen={sheet === 'accountId'}
        accounts={accounts}
        value={values.accountId}
        onSelect={(accountId) => {
          change({ accountId });
          close();
        }}
        onClose={close}
      />
      <Sheet isOpen={sheet === 'categoryId'} title="Pilih kategori" onClose={close}>
        {categories.length > 0 ? (
          <OptionList
            options={categoryOptions(categories)}
            value={values.categoryId}
            onSelect={(categoryId) => {
              // Keperluan yang kosong memakai nama kategori, jadi pesannya ikut hilang.
              change({ categoryId, title: values.title });
              close();
            }}
          />
        ) : (
          <>
            <Text className="font-regular text-body text-ink-soft">Belum ada kategori pengeluaran.</Text>
            <Button
              title="Tambah kategori"
              onPress={() => {
                close();
                router.push({ pathname: '/category/new', params: { type: 'expense' } });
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
      <ContactSheet
        isMulti
        isOpen={sheet === 'people'}
        contacts={contacts}
        values={people.friendIds}
        onSelect={toggleFriend}
        onClose={close}
      />
    </Screen>
  );
}
