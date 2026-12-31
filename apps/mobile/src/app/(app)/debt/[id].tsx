import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Group, ItemRow, Row, SectionTitle } from '@/components/list';
import { RecordFallback } from '@/components/record-fallback';
import { ReminderRow } from '@/components/reminder-row';
import { BackHeader, Screen } from '@/components/screen';
import { SummaryPanel } from '@/components/summary-panel';
import { longDate, shortDate } from '@/lib/date';
import { type DebtDetail, directionNames, isOverdue, isSettled, type Payment } from '@/lib/debts';
import type { Account } from '@/lib/finance';
import { formatMoney, isZero, subtractMoney } from '@/lib/money';
import { useAccounts, useDebt, useProfile, useToday } from '@/lib/queries';

/** Batang kemajuan; angkanya ditulis di bawahnya, jadi tidak dibacakan pembaca layar. */
function Progress({ paid, amount }: { paid: string; amount: string }) {
  const percent = Math.min(100, (Number(paid) / Number(amount)) * 100);
  return (
    <View className="mb-2 mt-2 h-2 overflow-hidden rounded-full bg-white/25">
      <View className="h-2 rounded-full bg-white" style={{ width: `${percent}%` }} />
    </View>
  );
}

interface PaymentRowProps {
  payment: Payment;
  isReceivable: boolean;
  accounts: Account[];
  today: string;
}

function PaymentRow({ payment, isReceivable, accounts, today }: PaymentRowProps) {
  const { kind, amount, txDate, accountId } = payment;
  const date = shortDate(txDate, today);
  if (kind === 'forgiven') {
    return <ItemRow icon="debt" name="Diikhlaskan" detail={date} amount={formatMoney(amount)} />;
  }
  const account = accounts.find((item) => item.accountId === accountId)?.name ?? 'akun lain';
  return (
    <ItemRow
      icon="debt"
      name={isReceivable ? 'Pelunasan' : 'Pembayaran'}
      detail={`${account}, ${date}`}
      amount={isReceivable ? `+${formatMoney(amount)}` : formatMoney(`-${amount}`)}
      isIncome={isReceivable}
    />
  );
}

function DebtView({ debt, accounts, today }: { debt: DebtDetail; accounts: Account[]; today: string }) {
  const router = useRouter();
  const { contactId, contactName, direction, amount, remaining, txDate, dueDate, note, splitBillId, payments } = debt;
  const kind = directionNames[direction];
  const isReceivable = direction === 'receivable';
  const isPaid = isSettled(debt);
  const paid = subtractMoney(amount, remaining);
  const account = accounts.find((item) => item.accountId === debt.accountId)?.name;

  return (
    <Screen
      isDense
      header={
        <View className="pb-5">
          <BackHeader title={note ?? kind} isTight />
          <SummaryPanel label={isPaid ? `${kind} lunas` : `Sisa ${kind.toLowerCase()}`} total={isPaid ? amount : remaining}>
            {!isPaid && !isZero(paid) && (
              <>
                <Progress paid={paid} amount={amount} />
                <Text className="font-regular text-note text-on-blue">
                  {`${formatMoney(paid)} dari ${formatMoney(amount)} sudah lunas`}
                </Text>
              </>
            )}
          </SummaryPanel>
        </View>
      }
    >
      <Group>
        <Row
          name="Teman"
          value={contactName}
          icon="next"
          onPress={() => router.push({ pathname: '/contact/[id]', params: { id: contactId } })}
        />
        <Row name="Tanggal" value={longDate(txDate, today)} />
        {dueDate && (
          <Row
            name="Jatuh tempo"
            value={`${longDate(dueDate, today)}${isOverdue(debt, today) ? ', sudah lewat' : ''}`}
          />
        )}
        {splitBillId ? (
          <Row
            name="Dari split bill"
            value="Lihat"
            icon="next"
            onPress={() => router.push({ pathname: '/split/[id]', params: { id: splitBillId } })}
          />
        ) : (
          <Row name="Akun" value={debt.accountId ? (account ?? 'akun lain') : 'Catatan lama'} />
        )}
      </Group>
      <View>
        <SectionTitle title="Riwayat pembayaran" />
        {payments.length === 0 && (
          <Text className="font-regular text-body text-ink-soft">Belum ada pembayaran.</Text>
        )}
        {payments.map((payment) => (
          <PaymentRow
            key={payment.paymentId}
            payment={payment}
            isReceivable={isReceivable}
            accounts={accounts}
            today={today}
          />
        ))}
      </View>
      {isReceivable && !isPaid && (
        <Group>
          <ReminderRow name={contactName} debts={[debt]} today={today} />
        </Group>
      )}
    </Screen>
  );
}

export default function DebtPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfile();
  const debt = useDebt(id);
  const accounts = useAccounts();
  const today = useToday();
  if (debt.data && accounts.data && today) return <DebtView debt={debt.data} accounts={accounts.data} today={today} />;
  return <RecordFallback title="Utang-piutang" record={debt} others={[profile, accounts]} />;
}
