import type { Debt, Payment, Split } from '../src/lib/debts';
import { addMoney, subtractMoney } from '../src/lib/money';
import { BCA, bca, financeApi, FOOD, gopay } from './finance-api';
import { fail, offline, ok } from './fake-api';
import type { Routes } from './open-app';

const id = (kind: string, n: number) => `${kind.repeat(8)}-0000-4000-8000-00000000000${n}`;
export const SARI = id('1', 1);
export const ANDI = id('1', 2);
export const NEW_FRIEND = id('1', 9);
export const BENSIN = id('2', 1);
export const PARKIR = id('2', 2);
export const MAKAN = id('2', 3);
export const SPLIT = id('3', 1);
const names: Record<string, string> = {};
/** Nama yang diubah satu tes tidak terbawa ke tes berikutnya. */
export const resetNames = () => Object.assign(names, { [SARI]: 'Sari', [ANDI]: 'Andi' });
resetNames();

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

/** Mencatat isi setiap permintaan yang mengubah data, dan mengingat perubahannya seperti server. */
function changes(routes: Routes, debts: Debt[], payments: Record<string, Payment[]>) {
  const sent: { route: string; body: any }[] = [];
  const saved = new Map<string, string>();
  let count = 0;
  const find = (debtId: string) => debts.find((item) => item.debtId === debtId)!;
  const detail = (debtId: string) => ok({ ...find(debtId), payments: payments[debtId] ?? [] });
  const change = (debtId: string, data: Partial<Debt>) => {
    debts[debts.indexOf(find(debtId))] = { ...find(debtId), ...data };
  };
  const recount = (debtId: string) => {
    const list = payments[debtId];
    const paid = addMoney(list.map((item) => item.amount));
    change(debtId, { remaining: subtractMoney(find(debtId).amount, paid), hasPayments: list.length > 0 });
    return detail(debtId);
  };
  const on = (route: string, reply: (body: any) => ReturnType<typeof ok>) => {
    routes[route] = (body) => {
      sent.push({ route, body });
      return reply(body);
    };
  };
  const removable = (debtId: string, paymentId: string) =>
    on(`DELETE /debts/${debtId}/payments/${paymentId}`, () => {
      payments[debtId] = payments[debtId].filter((item) => item.paymentId !== paymentId);
      return recount(debtId);
    });
  const serve = (debtId: string) => {
    routes[`GET /debts/${debtId}`] = () => detail(debtId);
    on(`PUT /debts/${debtId}`, ({ amount, ...data }) => {
      change(debtId, { ...data, amount, contactName: names[data.contactId] });
      return detail(debtId);
    });
    on(`DELETE /debts/${debtId}`, () => {
      debts.splice(debts.indexOf(find(debtId)), 1);
      routes[`GET /debts/${debtId}`] = () => fail(404, 'DEBT_NOT_FOUND', 'Utang tidak ditemukan');
      saved.clear();
      return ok({});
    });
    on(`POST /debts/${debtId}/payments`, ({ clientRequestId, ...data }) => {
      const paymentId = saved.get(clientRequestId);
      if (!paymentId || !payments[debtId].some((item) => item.paymentId === paymentId)) {
        const created = payment({ accountId: null, ...data, paymentId: `bayar-${++count}` });
        payments[debtId] = [...(payments[debtId] ?? []), created];
        saved.set(clientRequestId, created.paymentId);
        removable(debtId, created.paymentId);
      }
      return recount(debtId);
    });
    for (const { paymentId } of payments[debtId] ?? []) removable(debtId, paymentId);
  };
  debts.forEach(({ debtId }) => serve(debtId));
  on('POST /debts', ({ clientRequestId, ...data }) => {
    let debtId = saved.get(clientRequestId);
    if (!debtId) {
      debtId = `baru-${++count}`;
      debts.push(debt({ ...data, debtId }));
      saved.set(clientRequestId, debtId);
      serve(debtId);
    }
    return ok(find(debtId));
  });
  return sent;
}

/** Menyimpan split bill seperti server: kiriman ulang mengembalikan yang pertama. */
function serveSplits(routes: Routes, splits: Split[], sent: { route: string; body: any }[]) {
  const saved = new Map<string, string>();
  const from = (splitBillId: string, { clientRequestId: _code, ...input }: any): Split => ({
    ...input,
    splitBillId,
    hasPayments: false,
    shares: input.shares.map((share: Split['shares'][number]) => ({
      ...share,
      name: share.contactId && names[share.contactId],
      debtId: null,
      remaining: null,
    })),
  });
  const find = (splitBillId: string) => splits.findIndex((item) => item.splitBillId === splitBillId);
  const serve = (splitBillId: string) => {
    const path = `/splits/${splitBillId}`;
    routes[`GET ${path}`] = () =>
      find(splitBillId) < 0 ? fail(404, 'SPLIT_NOT_FOUND', 'Split bill tidak ditemukan') : ok(splits[find(splitBillId)]);
    routes[`PUT ${path}`] = (body) => {
      sent.push({ route: `PUT ${path}`, body });
      splits[find(splitBillId)] = from(splitBillId, body);
      return ok(splits[find(splitBillId)]);
    };
    routes[`DELETE ${path}`] = (body) => {
      sent.push({ route: `DELETE ${path}`, body });
      splits.splice(find(splitBillId), 1);
      return ok({});
    };
  };
  splits.forEach(({ splitBillId }) => serve(splitBillId));
  routes['POST /splits'] = (body) => {
    sent.push({ route: 'POST /splits', body });
    const splitBillId = saved.get(body.clientRequestId) ?? `split-${splits.length + 1}`;
    if (!saved.has(body.clientRequestId)) {
      splits.push(from(splitBillId, body));
      saved.set(body.clientRequestId, splitBillId);
      serve(splitBillId);
    }
    return ok(splits[find(splitBillId)]);
  };
}

/** Server palsu dengan teman dan utangnya; jumlah per teman dihitung dari utangnya. */
export const debtApi = (data: DebtData) => debtServer(data).routes;

export function debtServer({ debts = [], payments = {}, splits = [], transactions, contactIds = [SARI, ANDI] }: DebtData) {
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
  const sent = changes(routes, debts, payments);
  const serve = (contactId: string) => {
    routes[`GET /contacts/${contactId}`] = () =>
      ok({ ...contact(contactId), debts: debts.filter((item) => item.contactId === contactId) });
    routes[`PATCH /contacts/${contactId}`] = (body) => {
      sent.push({ route: `PATCH /contacts/${contactId}`, body });
      if (isTaken(body.name)) return fail(409, 'CONTACT_EXISTS', 'Teman dengan nama ini sudah ada');
      names[contactId] = body.name;
      return ok(contact(contactId));
    };
    routes[`DELETE /contacts/${contactId}`] = (body) => {
      sent.push({ route: `DELETE /contacts/${contactId}`, body });
      contactIds = contactIds.filter((item) => item !== contactId);
      return ok({});
    };
  };
  const isTaken = (name: string) => contactIds.some((item) => names[item].toLowerCase() === name.toLowerCase());
  contactIds.forEach(serve);
  routes['POST /contacts'] = (body) => {
    sent.push({ route: 'POST /contacts', body });
    if (isTaken(body.name)) return fail(409, 'CONTACT_EXISTS', 'Teman dengan nama ini sudah ada');
    names[NEW_FRIEND] = body.name;
    contactIds = [...contactIds, NEW_FRIEND];
    serve(NEW_FRIEND);
    return ok(contact(NEW_FRIEND));
  };
  serveSplits(routes, splits, sent);
  routes['GET /debts/hilang'] = () => fail(404, 'DEBT_NOT_FOUND', 'Utang tidak ditemukan');
  return { routes, sent };
}

/** Server menyimpan, tetapi balasan pertamanya hilang. */
export function loseFirstReply(routes: Routes, route: string) {
  const save = routes[route];
  let isLost = false;
  routes[route] = async (...request) => {
    const reply = await save(...request);
    if (isLost) return reply;
    isLost = true;
    return offline();
  };
}

/** Utang yang sudah dibayar sebagian. */
export const partlyPaid = debt({ remaining: subtractMoney('200000.00', '50000.00'), hasPayments: true });
