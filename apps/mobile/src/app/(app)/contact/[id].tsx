import { useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { DebtRow } from '@/components/debt-row';
import { Group, SectionTitle } from '@/components/list';
import { RecordFallback } from '@/components/record-fallback';
import { ReminderRow } from '@/components/reminder-row';
import { BackHeader, Screen } from '@/components/screen';
import { SummaryPanel } from '@/components/summary-panel';
import { type ContactDetail, isSettled } from '@/lib/debts';
import { isZero, subtractMoney } from '@/lib/money';
import { useContact, useProfile, useToday } from '@/lib/queries';

function ContactView({ contact, today }: { contact: ContactDetail; today: string }) {
  const { name, receivable, payable, debts } = contact;
  const net = subtractMoney(receivable, payable);
  const open = debts.filter((debt) => !isSettled(debt));
  const paid = debts.filter(isSettled);
  const toCollect = open.filter((debt) => debt.direction === 'receivable');
  const balance = isZero(net)
    ? 'Tidak ada selisih'
    : net.startsWith('-')
      ? `Kamu berutang ke ${name}`
      : `${name} berutang padamu`;

  return (
    <Screen
      isDense
      header={
        <View className="pb-5">
          <BackHeader title={name} isTight />
          <SummaryPanel
            label={balance}
            total={net.replace('-', '')}
            figures={[
              { label: 'Piutang', amount: receivable },
              { label: 'Utang', amount: payable },
            ]}
          />
        </View>
      }
    >
      <View>
        <SectionTitle title="Belum lunas" />
        {open.length === 0 && (
          <Text className="font-regular text-body text-ink-soft">Tidak ada yang perlu dilunasi.</Text>
        )}
        {open.map((debt) => (
          <DebtRow key={debt.debtId} debt={debt} today={today} isOwnScreen />
        ))}
      </View>
      {toCollect.length > 0 && (
        <Group>
          <ReminderRow name={name} debts={toCollect} today={today} />
        </Group>
      )}
      {paid.length > 0 && (
        <View>
          <SectionTitle title="Sudah lunas" />
          {paid.map((debt) => (
            <DebtRow key={debt.debtId} debt={debt} today={today} isOwnScreen />
          ))}
        </View>
      )}
    </Screen>
  );
}

export default function ContactPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfile();
  const contact = useContact(id);
  const today = useToday();
  if (contact.data && today) return <ContactView contact={contact.data} today={today} />;
  return <RecordFallback title="Teman" record={contact} others={[profile]} />;
}
