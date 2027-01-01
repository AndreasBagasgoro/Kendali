import type { CreateDebtInput, CreateSplitInput, PaymentInput, SplitPayer, UpdateDebtInput } from '@kendali/shared-schema';
import { api, ApiError } from './api';
import { addDays, longDate, shortDate } from './date';
import { FINANCE, rememberAccount } from './finance';
import { addMoney, formatMoney, isSameMoney, isZero } from './money';
import { queryClient } from './query-client';
import { saveTo, thenRefresh } from './save';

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

const sameName = (one: string, other: string) => one.trim().toLowerCase() === other.trim().toLowerCase();
/** Besar kecil huruf tidak dibedakan, sama dengan API. */
export const findByName = (contacts: Contact[], name: string) =>
  contacts.find((contact) => sameName(contact.name, name));

/** Teman yang baru dibuat, atau yang ternyata sudah ada dengan nama itu. */
export async function createContact(name: string): Promise<Contact> {
  let contact: Contact | undefined;
  try {
    contact = await api<Contact>('/contacts', { method: 'POST', body: { name } });
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'CONTACT_EXISTS') throw error;
    // Misalnya percobaan sebelumnya tersimpan, tetapi balasannya tidak sampai.
    contact = findByName(await getContacts(), name);
    if (!contact) throw error;
  }
  await saveTo(FINANCE, 'contacts', 'contactId', Promise.resolve(contact));
  return contact;
}

export const renameContact = (contactId: string, name: string) =>
  thenRefresh(
    FINANCE,
    api<Contact>(`/contacts/${contactId}`, { method: 'PATCH', body: { name } }).then((saved) => {
      queryClient.setQueryData<ContactDetail>([FINANCE, 'contact', contactId], (old) => old && { ...old, ...saved });
    }),
  );

/** Menghapus; yang sudah tidak ada dianggap berhasil, misalnya karena balasan sebelumnya tidak sampai. */
async function remove(path: string, missingCode: string): Promise<void> {
  try {
    await api(path, { method: 'DELETE' });
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== missingCode) throw error;
  }
}

/** Hanya untuk teman yang belum punya catatan. */
export const deleteContact = (contactId: string) =>
  thenRefresh(FINANCE, remove(`/contacts/${contactId}`, 'CONTACT_NOT_FOUND'));

const isSavedDebt = (saved: Debt, input: CreateDebtInput) =>
  saved.direction === input.direction &&
  saved.contactId === input.contactId &&
  saved.accountId === input.accountId &&
  saved.txDate === input.txDate &&
  saved.dueDate === input.dueDate &&
  saved.note === input.note &&
  isSameMoney(saved.amount, input.amount);

const removeDebt = (debtId: string) => remove(`/debts/${debtId}`, 'DEBT_NOT_FOUND');

async function recordDebt(input: CreateDebtInput): Promise<void> {
  const send = () => api<Debt>('/debts', { method: 'POST', body: input });
  const saved = await send();
  if (!isSavedDebt(saved, input)) {
    // Kiriman sebelumnya ternyata tersimpan, tetapi isiannya sudah diubah sejak itu.
    await removeDebt(saved.debtId);
    await send();
  }
  if (input.accountId) await rememberAccount(input.accountId);
}

/** Aman diulang dengan `clientRequestId` yang sama: utangnya tetap satu. */
export const createDebt = (input: CreateDebtInput) => thenRefresh(FINANCE, recordDebt(input));

/** Menampilkan jawaban server langsung di detail utang, lalu memuat ulang sisanya. */
const saveDebt = (debtId: string, request: Promise<DebtDetail>) =>
  thenRefresh(
    FINANCE,
    request.then((saved) => {
      queryClient.setQueryData([FINANCE, 'debt', debtId], saved);
    }),
  );

export const updateDebt = (debtId: string, input: UpdateDebtInput) =>
  saveDebt(debtId, api<DebtDetail>(`/debts/${debtId}`, { method: 'PUT', body: input }));

/** Hanya untuk utang yang belum punya pembayaran. */
export const deleteDebt = (debtId: string) => thenRefresh(FINANCE, removeDebt(debtId));

const removePayment = (debtId: string, paymentId: string) =>
  api<DebtDetail>(`/debts/${debtId}/payments/${paymentId}`, { method: 'DELETE' });

const isSavedPayment = (saved: Payment, input: PaymentInput) =>
  saved.kind === input.kind &&
  saved.txDate === input.txDate &&
  isSameMoney(saved.amount, input.amount) &&
  (input.kind === 'payment' ? saved.accountId === input.accountId : saved.categoryId === input.categoryId);

async function recordPayment(debtId: string, input: PaymentInput, knownIds: string[]): Promise<DebtDetail> {
  const send = () => api<DebtDetail>(`/debts/${debtId}/payments`, { method: 'POST', body: input });
  const saved = await send();
  const added = saved.payments.filter(({ paymentId }) => !knownIds.includes(paymentId));
  if (added.length !== 1 || isSavedPayment(added[0], input)) return saved;
  // Kiriman sebelumnya ternyata tersimpan, tetapi isiannya sudah diubah sejak itu.
  await removePayment(debtId, added[0].paymentId);
  return send();
}

/**
 * Aman diulang dengan `clientRequestId` yang sama: pembayarannya tetap satu.
 * `knownIds`: pembayaran yang sudah ada sebelum kiriman pertama.
 */
export const addPayment = (debtId: string, input: PaymentInput, knownIds: string[]) =>
  saveDebt(debtId, recordPayment(debtId, input, knownIds));

async function erasePayment(debtId: string, paymentId: string): Promise<DebtDetail> {
  try {
    return await removePayment(debtId, paymentId);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'PAYMENT_NOT_FOUND') throw error;
    return getDebt(debtId);
  }
}

export const deletePayment = (debtId: string, paymentId: string) => saveDebt(debtId, erasePayment(debtId, paymentId));

const payerOf = (payer: SplitPayer) => ('accountId' in payer ? payer.accountId : payer.contactId);

function isSavedSplit(saved: Split, input: CreateSplitInput): boolean {
  const amountOf = (contactId: string | null) => saved.shares.find((share) => share.contactId === contactId)?.amount;
  return (
    saved.title === input.title &&
    saved.txDate === input.txDate &&
    saved.categoryId === input.categoryId &&
    payerOf(saved.payer) === payerOf(input.payer) &&
    isSameMoney(saved.total, input.total) &&
    saved.shares.length === input.shares.length &&
    input.shares.every(({ contactId, amount }) => {
      const old = amountOf(contactId);
      return old !== undefined && isSameMoney(old, amount);
    })
  );
}

const replaceSplit = (splitBillId: string, { clientRequestId: _code, ...body }: CreateSplitInput) =>
  api<Split>(`/splits/${splitBillId}`, { method: 'PUT', body });

async function recordSplit(input: CreateSplitInput): Promise<void> {
  const saved = await api<Split>('/splits', { method: 'POST', body: input });
  // Kiriman sebelumnya ternyata tersimpan, tetapi isiannya sudah diubah sejak itu.
  if (!isSavedSplit(saved, input)) await replaceSplit(saved.splitBillId, input);
  if ('accountId' in input.payer) await rememberAccount(input.payer.accountId);
}

/** Aman diulang dengan `clientRequestId` yang sama: split bill-nya tetap satu. */
export const createSplit = (input: CreateSplitInput) => thenRefresh(FINANCE, recordSplit(input));

export const updateSplit = (splitBillId: string, input: CreateSplitInput) =>
  thenRefresh(
    FINANCE,
    replaceSplit(splitBillId, input).then((saved) => {
      queryClient.setQueryData([FINANCE, 'split', splitBillId], saved);
    }),
  );

/** Hanya untuk split bill yang belum dibayar siapa pun. */
export const deleteSplit = (splitBillId: string) =>
  thenRefresh(FINANCE, remove(`/splits/${splitBillId}`, 'SPLIT_NOT_FOUND'));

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
