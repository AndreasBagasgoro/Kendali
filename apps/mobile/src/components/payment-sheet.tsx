import { type PaymentInput, paymentSchema } from '@kendali/shared-schema';
import { type ReactNode, useState } from 'react';
import { Text } from 'react-native';
import { longDate } from '@/lib/date';
import { addPayment, type DebtDetail } from '@/lib/debts';
import type { Account, Category } from '@/lib/finance';
import { formatMoney, isZero, subtractMoney } from '@/lib/money';
import { newRequestId } from '@/lib/save';
import { useForm } from '@/lib/use-form';
import { BalanceField } from './balance-field';
import { Button } from './button';
import { Calendar } from './calendar';
import { ErrorMessage } from './error-message';
import { Group, Row } from './list';
import { accountOptions, categoryOptions, OptionList } from './option-list';
import { Sheet } from './sheet';
import { FieldError } from './text-field';

/** Satu percobaan membayar. Kodenya sama selama belum berhasil, supaya kiriman ulang tidak tercatat dua kali. */
interface Attempt {
  requestId: string;
  knownIds: string[];
}

const idsOf = ({ payments }: DebtDetail) => payments.map(({ paymentId }) => paymentId);
const newAttempt = (debt: DebtDetail): Attempt => ({ requestId: newRequestId(), knownIds: idsOf(debt) });

interface AttemptFormProps {
  debt: DebtDetail;
  attempt: Attempt;
  onDone: () => void;
}

/**
 * Isi lembar dibuat ulang setiap dibuka. Percobaan yang gagal dilanjutkan, kecuali pembayarannya
 * ternyata sudah tampil di riwayat: yang dikirim berikutnya adalah pembayaran lain.
 */
function PaymentAttempt({ debt, children }: { debt: DebtDetail; children: (attempt: Attempt) => ReactNode }) {
  const [attempt] = useState(() => {
    const last = attempts.get(debt.debtId);
    const isSeen = last && idsOf(debt).some((id) => !last.knownIds.includes(id));
    const next = last && !isSeen ? last : newAttempt(debt);
    attempts.set(debt.debtId, next);
    return next;
  });
  return children(attempt);
}
const attempts = new Map<string, Attempt>();

async function send({ debt, attempt, onDone }: AttemptFormProps, input: PaymentInput) {
  await addPayment(debt.debtId, input, attempt.knownIds);
  attempts.delete(debt.debtId);
  onDone();
}

type View = 'form' | 'accountId' | 'txDate' | 'categoryId';

interface PaymentFormProps extends AttemptFormProps {
  accounts: Account[];
  today: string;
  view: View;
  setView: (view: View) => void;
}

function PaymentForm(props: PaymentFormProps) {
  const { attempt, today, view, setView } = props;
  // Sisa saat lembar dibuka: setelah kiriman yang balasannya hilang, sisa terbaru sudah berkurang.
  const [debt] = useState(props.debt);
  const { remaining, txDate: debtDate, contactName } = debt;
  const isReceivable = debt.direction === 'receivable';
  const accounts = props.accounts.filter((account) => !account.isArchived);
  const [schema] = useState(() =>
    paymentSchema.refine(({ amount }) => !subtractMoney(remaining, amount).startsWith('-'), {
      message: `Melebihi sisa. Paling banyak ${formatMoney(remaining)}.`,
      path: ['amount'],
    }),
  );
  const usual = accounts.find(({ accountId }) => accountId === debt.accountId) ?? accounts[0];
  const form = useForm(
    schema,
    {
      kind: 'payment',
      amount: remaining.replace(/\.00$/, ''),
      txDate: today,
      accountId: usual?.accountId ?? '',
      clientRequestId: attempt.requestId,
    },
    (input) => send(props, input),
  );
  const { values, errors, change } = form;

  if (view === 'accountId') {
    return (
      <OptionList
        options={accountOptions(accounts)}
        value={values.accountId}
        onSelect={(accountId) => {
          change({ accountId });
          setView('form');
        }}
      />
    );
  }
  if (view === 'txDate') {
    return (
      <Calendar
        value={values.txDate}
        today={today}
        min={debtDate}
        onSelect={(txDate) => {
          change({ txDate });
          setView('form');
        }}
      />
    );
  }
  return (
    <>
      <Text className="font-regular text-body text-ink-soft">
        {`Sisa ${isReceivable ? `piutang ${contactName}` : `utangmu ke ${contactName}`} ${formatMoney(remaining)}. Boleh dicicil.`}
      </Text>
      <ErrorMessage message={errors.form} />
      <BalanceField label="Nominal" selectTextOnFocus onSubmitEditing={form.submit} {...form.field('amount')} />
      <Group>
        <Row
          name={isReceivable ? 'Masuk ke' : 'Dari akun'}
          value={accounts.find(({ accountId }) => accountId === values.accountId)?.name ?? 'Belum ada akun aktif'}
          icon="next"
          onPress={() => setView('accountId')}
        />
        <Row name="Tanggal" value={longDate(values.txDate, today)} icon="next" onPress={() => setView('txDate')} />
      </Group>
      {errors.accountId && <FieldError message={errors.accountId} />}
      {errors.txDate && <FieldError message={errors.txDate} />}
      <Button
        title={isReceivable ? 'Simpan pelunasan' : 'Simpan pembayaran'}
        busy={form.isBusy}
        onPress={form.submit}
      />
    </>
  );
}

interface PaymentSheetProps {
  isOpen: boolean;
  debt: DebtDetail;
  accounts: Account[];
  today: string;
  onClose: () => void;
}

/** Menerima pelunasan piutang atau membayar utang, sekaligus atau dicicil. */
export function PaymentSheet({ isOpen, debt, accounts, today, onClose }: PaymentSheetProps) {
  // Pilihan akun dan tanggal menggantikan isi lembar, karena iPhone tidak bisa menukar dua lembar.
  const [view, setView] = useState<View>('form');
  const back = () => (view === 'form' ? onClose() : setView('form'));
  const title = debt.direction === 'receivable' ? 'Terima pelunasan' : 'Bayar utang';
  return (
    <Sheet isOpen={isOpen} title={view === 'form' ? title : view === 'accountId' ? 'Pilih akun' : undefined} onClose={back}>
      <PaymentAttempt debt={debt}>
        {(attempt) => (
          <PaymentForm
            debt={debt}
            attempt={attempt}
            accounts={accounts}
            today={today}
            view={view}
            setView={setView}
            onDone={onClose}
          />
        )}
      </PaymentAttempt>
      <Button variant="secondary" title="Batal" onPress={back} />
    </Sheet>
  );
}

interface ForgiveFormProps extends AttemptFormProps {
  categories: Category[];
  today: string;
  view: View;
  setView: (view: View) => void;
}

function ForgiveForm(props: ForgiveFormProps) {
  const { attempt, today, view, setView } = props;
  const [debt] = useState(props.debt);
  const isReceivable = debt.direction === 'receivable';
  const categories = props.categories.filter(({ type }) => type === (isReceivable ? 'expense' : 'income'));
  const usual = categories.find(({ icon }) => icon === 'other');
  const form = useForm(
    paymentSchema,
    {
      kind: 'forgiven',
      amount: debt.remaining,
      txDate: today,
      categoryId: usual?.categoryId ?? '',
      clientRequestId: attempt.requestId,
    },
    (input) => send(props, input),
  );
  const { values, errors, change } = form;

  if (view === 'categoryId') {
    return (
      <OptionList
        options={categoryOptions(categories)}
        value={values.categoryId}
        onSelect={(categoryId) => {
          change({ categoryId });
          setView('form');
        }}
      />
    );
  }
  const category = categories.find(({ categoryId }) => categoryId === values.categoryId);
  return (
    <>
      <Text className="font-regular text-body text-ink-soft">
        {isReceivable
          ? `Utang ${debt.contactName} dianggap lunas. Jumlahnya dicatat sebagai pengeluaranmu, dan saldo akun tidak berubah.`
          : `Utangmu ke ${debt.contactName} dianggap lunas. Jumlahnya dicatat sebagai pemasukan, dan saldo akun tidak berubah.`}
      </Text>
      <ErrorMessage message={errors.form ?? errors.amount ?? errors.txDate} />
      <Group>
        <Row
          name="Kategori"
          value={category?.name ?? 'Pilih'}
          tone={category ? 'plain' : 'action'}
          icon="next"
          onPress={() => setView('categoryId')}
        />
      </Group>
      {errors.categoryId && <FieldError message={errors.categoryId} />}
      <Button title={isReceivable ? 'Ikhlaskan' : 'Tandai lunas'} busy={form.isBusy} onPress={form.submit} />
    </>
  );
}

interface ForgiveSheetProps {
  isOpen: boolean;
  debt: DebtDetail;
  categories: Category[];
  today: string;
  onClose: () => void;
}

/** Konfirmasi menganggap lunas sisa utang tanpa uang berpindah. */
export function ForgiveSheet({ isOpen, debt, categories, today, onClose }: ForgiveSheetProps) {
  const [view, setView] = useState<View>('form');
  const back = () => (view === 'form' ? onClose() : setView('form'));
  const amount = formatMoney(debt.remaining);
  const title = debt.direction === 'receivable' ? `Ikhlaskan ${amount}?` : `${amount} diikhlaskan?`;
  // Sisa nol berarti baru saja berhasil; judulnya tidak perlu berganti selama lembar menutup.
  const heading = isZero(debt.remaining) ? undefined : title;
  return (
    <Sheet isOpen={isOpen} title={view === 'form' ? heading : 'Pilih kategori'} onClose={back}>
      <PaymentAttempt debt={debt}>
        {(attempt) => (
          <ForgiveForm
            debt={debt}
            attempt={attempt}
            categories={categories}
            today={today}
            view={view}
            setView={setView}
            onDone={onClose}
          />
        )}
      </PaymentAttempt>
      <Button variant="secondary" title="Batal" onPress={back} />
    </Sheet>
  );
}
