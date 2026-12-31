import type { Debt, Payment, Split } from '../src/lib/debts';
import { addMoney, subtractMoney } from '../src/lib/money';
import { BCA, bca, financeApi, FOOD, gopay } from './finance-api';
import { fail, ok } from './fake-api';

const id = (kind: string, n: number) => `${kind.repeat(8)}-0000-4000-8000-00000000000${n}`;
export const SARI = id('1', 1);
export const ANDI = id('1', 2);
export const BENSIN = id('2', 1);
export const PARKIR = id('2', 2);
export const MAKAN = id('2', 3);
export const SPLIT = id('3', 1);
const names: Record<string, string> = { [SARI]: 'Sari', [ANDI]: 'Andi' };

export const debt = (data: Partial<Debt> = {}): Debt => {
  const contactId = data.contactId ?? SARI;
  const amount = data.amount ?? '200000.00';
  return {
    debtId: BENSIN,
    contactId,
    contactName: names[contactId],
    direction: 'receivable',
    amount,
    remaining: amount,
    txDate: '2026-12-15',
    dueDate: null,
    note: 'Bensin',
    accountId: BCA,
    splitBillId: null,
    hasPayments: false,
    ...data,
  };
};
export const payment = (data: Partial<Payment> = {}): Payment => ({
  paymentId: id('4', 1),
  kind: 'payment',
  amount: '50000.00',
  txDate: '2026-12-18',
  accountId: gopay.accountId,
  categoryId: null,
  ...data,
});
export const split = (data: Partial<Split> = {}): Split => ({
  splitBillId: SPLIT,
  title: 'Makan malam',
  total: '300000.00',
  txDate: '2026-12-19',
  categoryId: FOOD,
  payer: { accountId: BCA },
  shares: [
    { contactId: null, name: null, amount: '100000.00', debtId: null, remaining: null },
    { contactId: ANDI, name: 'Andi', amount: '100000.00', debtId: MAKAN, remaining: '100000.00' },
    { contactId: SARI, name: 'Sari', amount: '100000.00', debtId: BENSIN, remaining: '0.00' },
  ],
  hasPayments: true,
  ...data,
});

interface DebtData {
  debts?: Debt[];
  payments?: Record<string, Payment[]>;
  splits?: Split[];
  transactions?: object[];
  contactIds?: string[];
}

/** Server palsu dengan teman dan utangnya; jumlah per teman dihitung dari utangnya. */
export function debtApi({ debts = [], payments = {}, splits = [], transactions, contactIds = [SARI, ANDI] }: DebtData) {
  const isOpen = ({ remaining }: Debt) => /[1-9]/.test(remaining);
  const sum = (contactId: string, direction: Debt['direction']) =>
    addMoney(
      debts.filter((item) => item.contactId === contactId && item.direction === direction).map((item) => item.remaining),
    );
  const contact = (contactId: string) => ({
    contactId,
    name: names[contactId],
    receivable: sum(contactId, 'receivable'),
    payable: sum(contactId, 'payable'),
    isUsed: debts.some((item) => item.contactId === contactId),
  });
  const routes = financeApi([bca, gopay], transactions);
  routes['GET /contacts'] = () => ok(contactIds.map(contact));
  routes['GET /debts'] = () => ok(debts.filter(isOpen));
  for (const contactId of contactIds) {
    routes[`GET /contacts/${contactId}`] = () =>
      ok({ ...contact(contactId), debts: debts.filter((item) => item.contactId === contactId) });
  }
  for (const item of debts) {
    routes[`GET /debts/${item.debtId}`] = () => ok({ ...item, payments: payments[item.debtId] ?? [] });
  }
  for (const item of splits) routes[`GET /splits/${item.splitBillId}`] = () => ok(item);
  routes['GET /debts/hilang'] = () => fail(404, 'DEBT_NOT_FOUND', 'Utang tidak ditemukan');
  return routes;
}

/** Utang yang sudah dibayar sebagian. */
export const partlyPaid = debt({ remaining: subtractMoney('200000.00', '50000.00'), hasPayments: true });
