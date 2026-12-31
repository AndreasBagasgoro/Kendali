import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ErrorMessage } from '@/components/error-message';
import { Icon } from '@/components/icons';
import { Group, ItemRow, Row, SectionTitle } from '@/components/list';
import { ForgiveSheet, PaymentSheet } from '@/components/payment-sheet';
import { RecordFallback } from '@/components/record-fallback';
import { ReminderRow } from '@/components/reminder-row';
import { BackHeader, Screen } from '@/components/screen';
import { SummaryPanel } from '@/components/summary-panel';
import { longDate, shortDate } from '@/lib/date';
import {
  type DebtDetail,
  deleteDebt,
  deletePayment,
  directionNames,
  isOverdue,
  isSettled,
  type Payment,
} from '@/lib/debts';
import type { Account, Category } from '@/lib/finance';
import { addMoney, formatMoney, isZero, subtractMoney } from '@/lib/money';
import { useAccounts, useCategories, useDebt, useProfile, useToday } from '@/lib/queries';
import { useAction } from '@/lib/use-form';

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
  accountName: string;
  today: string;
  onPress: () => void;
}

function PaymentRow({ payment, isReceivable, accountName, today, onPress }: PaymentRowProps) {
  const { kind, amount, txDate } = payment;
  const next = <Icon name="next" color="#3A4C6E" />;
  const date = shortDate(txDate, today);
  if (kind === 'forgiven') {
    return (
      <ItemRow icon="debt" name="Diikhlaskan" detail={date} amount={formatMoney(amount)} onPress={onPress}>
        {next}
      </ItemRow>
    );
  }
  return (
    <ItemRow
      icon="debt"
      name={isReceivable ? 'Pelunasan' : 'Pembayaran'}
      detail={`${accountName}, ${date}`}
      amount={isReceivable ? `+${formatMoney(amount)}` : formatMoney(`-${amount}`)}
      isIncome={isReceivable}
      onPress={onPress}
    >
      {next}
    </ItemRow>
  );
}

interface DebtViewProps {
  debt: DebtDetail;
  accounts: Account[];
  categories: Category[];
  today: string;
}

function DebtView({ debt, accounts, categories, today }: DebtViewProps) {
  const router = useRouter();
  const { errors, isBusy, run } = useAction();
  const [sheet, setSheet] = useState<'pay' | 'forgive' | 'delete' | 'payment'>();
  const [removing, setRemoving] = useState<Payment>();
  const close = () => setSheet(undefined);
  const { debtId, contactId, contactName, direction, amount, remaining, txDate, dueDate, note, splitBillId, hasPayments, payments } = debt;
  const kind = directionNames[direction];
  const isReceivable = direction === 'receivable';
  const isPaid = isSettled(debt);
  const paid = subtractMoney(amount, remaining);
  const nameOf = (accountId: string | null) =>
    accounts.find((item) => item.accountId === accountId)?.name ?? 'akun lain';

  const paymentName = ({ kind: paymentKind }: Payment) =>
    paymentKind === 'forgiven' ? 'pengikhlasan' : isReceivable ? 'pelunasan' : 'pembayaran';
  /** Akibat menghapus satu pembayaran: saldonya kembali dan sisanya bertambah. */
  function removalMessage({ kind: paymentKind, amount: value, accountId }: Payment): string {
    const left = `sisanya menjadi ${formatMoney(addMoney([remaining, value]))}.`;
    if (paymentKind === 'forgiven') {
      return `Catatan ${isReceivable ? 'pengeluarannya' : 'pemasukannya'} ikut dihapus dan ${left}`;
    }
    return `Saldo ${nameOf(accountId)} ${isReceivable ? 'berkurang' : 'bertambah'} ${formatMoney(value)} dan ${left}`;
  }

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
      <ErrorMessage message={errors.form} />
      {!isPaid && <Button title={isReceivable ? 'Terima pelunasan' : 'Bayar utang'} onPress={() => setSheet('pay')} />}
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
          <Row name="Akun" value={debt.accountId ? nameOf(debt.accountId) : 'Catatan lama'} />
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
            accountName={nameOf(payment.accountId)}
            today={today}
            onPress={() => {
              setRemoving(payment);
              setSheet('payment');
            }}
          />
        ))}
      </View>
      <Group>
        {isReceivable && !isPaid && <ReminderRow name={contactName} debts={[debt]} today={today} />}
        {!isPaid && (
          <Row
            name={isReceivable ? 'Ikhlaskan sisa' : `Diikhlaskan ${contactName}`}
            icon="next"
            onPress={() => setSheet('forgive')}
          />
        )}
        <Row
          name="Ubah"
          icon="next"
          onPress={() => router.push({ pathname: '/debt/[id]/edit', params: { id: debtId } })}
        />
        {!hasPayments && !splitBillId && (
          <Row name="Hapus" icon="next" tone="danger" isBusy={isBusy} onPress={() => setSheet('delete')} />
        )}
      </Group>

      <PaymentSheet isOpen={sheet === 'pay'} debt={debt} accounts={accounts} today={today} onClose={close} />
      <ForgiveSheet isOpen={sheet === 'forgive'} debt={debt} categories={categories} today={today} onClose={close} />
      <ConfirmSheet
        isOpen={sheet === 'payment'}
        title={removing ? `Hapus ${paymentName(removing)} ${formatMoney(removing.amount)}?` : ''}
        message={removing ? removalMessage(removing) : ''}
        confirmTitle="Hapus"
        onConfirm={() => {
          close();
          if (removing) void run(() => deletePayment(debtId, removing.paymentId));
        }}
        onCancel={close}
      />
      <ConfirmSheet
        isOpen={sheet === 'delete'}
        title="Hapus catatan ini?"
        message={
          debt.accountId
            ? `Saldo ${nameOf(debt.accountId)} dihitung ulang tanpa catatan ini. Catatan yang dihapus tidak bisa dikembalikan.`
            : 'Saldo akun tidak berubah. Catatan yang dihapus tidak bisa dikembalikan.'
        }
        confirmTitle="Hapus"
        onConfirm={() => {
          close();
          void run(async () => {
            await deleteDebt(debtId);
            router.back();
          });
        }}
        onCancel={close}
      />
    </Screen>
  );
}

export default function DebtPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfile();
  const debt = useDebt(id);
  const accounts = useAccounts();
  const categories = useCategories();
  const today = useToday();
  if (debt.data && accounts.data && categories.data && today) {
    return <DebtView debt={debt.data} accounts={accounts.data} categories={categories.data} today={today} />;
  }
  return <RecordFallback title="Utang-piutang" record={debt} others={[profile, accounts, categories]} />;
}
