import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { DebtRow } from '@/components/debt-row';
import { ItemRow, SectionTitle } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { SummaryPanel } from '@/components/summary-panel';
import { type Contact, isDueSoon } from '@/lib/debts';
import { addMoney, formatMoney, isZero, subtractMoney } from '@/lib/money';
import { useContacts, useDebts, useProfile, useToday } from '@/lib/queries';

/** Selisih piutang dan utang dengan satu teman. `openCount`: catatan yang belum lunas. */
function ContactRow({ contact, openCount }: { contact: Contact; openCount: number }) {
  const router = useRouter();
  const net = subtractMoney(contact.receivable, contact.payable);
  const kind = isZero(net) ? 'impas' : net.startsWith('-') ? 'utang' : 'piutang';
  return (
    <ItemRow
      person={contact.name}
      name={contact.name}
      detail={openCount > 0 ? `${openCount} catatan` : contact.isUsed ? 'Sudah lunas' : 'Belum ada catatan'}
      amount={openCount > 0 ? formatMoney(net.replace('-', '')) : undefined}
      amountDetail={openCount > 0 ? kind : undefined}
      onPress={() => router.push({ pathname: '/contact/[id]', params: { id: contact.contactId } })}
    />
  );
}

export default function Debts() {
  const router = useRouter();
  const profile = useProfile();
  const contacts = useContacts();
  const debts = useDebts();
  const today = useToday();
  const title = 'Utang-piutang';

  if (!contacts.data || !debts.data || !today) {
    return (
      <Screen header={<BackHeader title={title} />}>
        <LoadState queries={[profile, contacts, debts]} />
      </Screen>
    );
  }
  if (contacts.data.length === 0) {
    return (
      <Screen header={<BackHeader title={title} />}>
        <Text accessibilityRole="header" className="font-strong text-heading text-ink">
          Belum ada utang atau piutang
        </Text>
        <Text className="font-regular text-body text-ink-soft">
          Uang yang kamu pinjamkan atau pinjam, juga bagian temanmu dari split bill, akan muncul di sini.
        </Text>
        <Button title="Catat utang-piutang" onPress={() => router.push('/debt/new')} />
        <Button variant="secondary" title="Buat split bill" onPress={() => router.push('/split/new')} />
      </Screen>
    );
  }

  const openCounts = new Map<string, number>();
  for (const { contactId } of debts.data) openCounts.set(contactId, (openCounts.get(contactId) ?? 0) + 1);
  const countOf = ({ contactId }: Contact) => openCounts.get(contactId) ?? 0;
  const friends = [
    ...contacts.data.filter((contact) => countOf(contact) > 0),
    ...contacts.data.filter((contact) => countOf(contact) === 0),
  ];
  const dueSoon = debts.data.filter((debt) => isDueSoon(debt, today));
  const receivable = addMoney(contacts.data.map((contact) => contact.receivable));
  const payable = addMoney(contacts.data.map((contact) => contact.payable));

  return (
    <Screen
      isDense
      header={
        <View className="pb-5">
          <BackHeader title={title} isTight />
          <SummaryPanel
            label="Piutang"
            total={receivable}
            figures={[
              { label: 'Utang', amount: payable },
              { label: 'Selisih', amount: subtractMoney(receivable, payable) },
            ]}
          />
        </View>
      }
    >
      {dueSoon.length > 0 && (
        <View>
          <SectionTitle title="Segera jatuh tempo" />
          {dueSoon.map((debt) => (
            <DebtRow key={debt.debtId} debt={debt} today={today} />
          ))}
        </View>
      )}
      <View>
        <SectionTitle title="Teman" />
        {friends.map((contact) => (
          <ContactRow key={contact.contactId} contact={contact} openCount={countOf(contact)} />
        ))}
      </View>
      <Button variant="secondary" title="Catat utang-piutang" onPress={() => router.push('/debt/new')} />
    </Screen>
  );
}
