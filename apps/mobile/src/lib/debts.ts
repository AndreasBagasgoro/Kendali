import type { SplitPayer } from '@kendali/shared-schema';
import { api } from './api';
import { addDays, longDate, shortDate } from './date';
import { addMoney, formatMoney, isZero } from './money';

export interface Contact {
  contactId: string;
  name: string;
  /** Sisa piutang dan sisa utang, belum saling dikurangi. */
  receivable: string;
  payable: string;
  isUsed: boolean;
}

export interface Debt {
  debtId: string;
  contactId: string;
  contactName: string;
  direction: 'receivable' | 'payable';
  amount: string;
  remaining: string;
  txDate: string;
  dueDate: string | null;
  note: string | null;
  /** Kosong untuk utang lama dan utang dari split bill yang dibayar teman. */
  accountId: string | null;
  splitBillId: string | null;
  hasPayments: boolean;
}

export interface Payment {
  paymentId: string;
  kind: 'payment' | 'forgiven';
  amount: string;
  txDate: string;
  accountId: string | null;
  categoryId: string | null;
}

export interface Share {
  /** Kosong untuk bagian pengguna sendiri. */
  contactId: string | null;
  name: string | null;
  amount: string;
  debtId: string | null;
  remaining: string | null;
}

export interface Split {
  splitBillId: string;
  title: string;
  total: string;
  txDate: string;
  categoryId: string | null;
  payer: SplitPayer;
  shares: Share[];
  hasPayments: boolean;
}

export type ContactDetail = Contact & { debts: Debt[] };
export type DebtDetail = Debt & { payments: Payment[] };

export const getContacts = () => api<Contact[]>('/contacts');
export const getContact = (contactId: string) => api<ContactDetail>(`/contacts/${contactId}`);
/** Hanya yang belum lunas. */
export const getDebts = () => api<Debt[]>('/debts');
export const getDebt = (debtId: string) => api<DebtDetail>(`/debts/${debtId}`);
export const getSplit = (splitBillId: string) => api<Split>(`/splits/${splitBillId}`);

export const isSettled = (debt: Debt) => isZero(debt.remaining);
export const directionNames = { receivable: 'Piutang', payable: 'Utang' };

export const isOverdue = (debt: Debt, today: string) =>
  !isSettled(debt) && debt.dueDate !== null && debt.dueDate < today;

/** "lewat jatuh tempo 17 Des", atau kosong bila tidak punya jatuh tempo. */
export function dueText(debt: Debt, today: string): string | undefined {
  if (!debt.dueDate) return undefined;
  if (isOverdue(debt, today)) return `lewat jatuh tempo ${shortDate(debt.dueDate, today)}`;
  return debt.dueDate === today ? 'jatuh tempo hari ini' : `jatuh tempo ${shortDate(debt.dueDate, today)}`;
}

const DUE_SOON_DAYS = 7;

/** Yang sudah lewat atau jatuh tempo dalam seminggu. */
export const isDueSoon = ({ dueDate }: Debt, today: string) =>
  dueDate !== null && dueDate <= addDays(today, DUE_SOON_DAYS);

/** Pesan untuk dikirim ke teman; `debts` hanya piutang yang belum lunas. */
export function reminderText(name: string, debts: Debt[], today: string): string {
  const items = debts.map(
    ({ note, txDate, remaining }) => `- ${note ?? `Pinjaman ${longDate(txDate, today)}`}: ${formatMoney(remaining)}`,
  );
  const total = debts.length > 1 ? [`Total: ${formatMoney(addMoney(debts.map(({ remaining }) => remaining)))}`] : [];
  return [`Hai ${name}, ini catatan yang belum lunas:`, ...items, ...total, 'Terima kasih!'].join('\n');
}
