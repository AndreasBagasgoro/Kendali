import { useRouter } from 'expo-router';
import { shortDate } from '@/lib/date';
import { type Debt, directionNames, dueText, isOverdue, isSettled } from '@/lib/debts';
import { formatMoney } from '@/lib/money';
import { ItemRow } from './list';

interface DebtRowProps {
  debt: Debt;
  today: string;
  /** Di layar temannya sendiri, namanya tidak diulang. */
  isOwnScreen?: boolean;
}

/** Baris utang atau piutang dengan sisanya; menekannya membuka detail. */
export function DebtRow({ debt, today, isOwnScreen = false }: DebtRowProps) {
  const router = useRouter();
  const { debtId, contactName, direction, amount, remaining, note, txDate } = debt;
  const isPaid = isSettled(debt);
  const when = (!isPaid && dueText(debt, today)) || shortDate(txDate, today);
  const detail = isOwnScreen ? when.charAt(0).toUpperCase() + when.slice(1) : `${contactName}, ${when}`;
  return (
    <ItemRow
      person={contactName}
      name={note ?? directionNames[direction]}
      detail={detail}
      isUrgent={isOverdue(debt, today)}
      amount={formatMoney(isPaid ? amount : remaining)}
      amountDetail={isPaid ? 'lunas' : directionNames[direction].toLowerCase()}
      onPress={() => router.push({ pathname: '/debt/[id]', params: { id: debtId } })}
    />
  );
}
