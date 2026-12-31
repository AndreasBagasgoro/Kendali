import { todayDate } from '../src/lib/date';
import { ok } from './fake-api';
import type { Routes } from './open-app';

export const BCA = 'aaaaaaaa-0000-4000-8000-000000000001';
export const GOPAY = 'aaaaaaaa-0000-4000-8000-000000000002';
export const FOOD = 'cccccccc-0000-4000-8000-000000000001';
export const SALARY = 'cccccccc-0000-4000-8000-000000000002';
export const T1 = 'dddddddd-0000-4000-8000-000000000001';

export const account = (accountId: string, name: string, type: string, currentBalance: string, isArchived = false) => ({
  accountId,
  name,
  type,
  initialBalance: '0.00',
  currentBalance,
  currency: 'IDR',
  isArchived,
});
export const bca = account(BCA, 'BCA', 'bank', '11750000.00');
export const gopay = account(GOPAY, 'GoPay', 'ewallet', '430500.50');

export const transaction = (data: object) => ({
  transactionId: T1,
  type: 'expense',
  accountId: BCA,
  counterpartAccountId: null,
  categoryId: FOOD,
  amount: '27000.00',
  feeAmount: '0.00',
  note: null,
  txDate: todayDate('Asia/Jakarta'),
  source: null,
  contactName: null,
  ...data,
});

export const category = (categoryId: string, name: string, type: string, icon: string) => ({
  categoryId,
  name,
  type,
  icon,
  color: null,
  isDefault: true,
});
export const salary = category(SALARY, 'Gaji', 'income', 'salary');
export const food = category(FOOD, 'Makan & minum', 'expense', 'food');

/** Server palsu yang mengingat akun, supaya layar diuji sampai data barunya tampil. */
export function financeApi(
  accounts: ReturnType<typeof account>[],
  transactions: object[] = [],
  categories = [salary, food],
) {
  const find = (id: string) => accounts.findIndex(({ accountId }) => accountId === id);
  const change = (id: string, data: object) => {
    accounts[find(id)] = { ...accounts[find(id)], ...data };
    return ok(accounts[find(id)]);
  };
  const routes: Routes = {
    'GET /accounts': () => ok([...accounts]),
    'GET /categories': () => ok([...categories]),
    'GET /contacts': () => ok([]),
    'GET /transactions': () => ok({ items: transactions, nextCursor: null }),
    'GET /transactions/summary': () => ok({ income: '8500000.00', expense: '3275000.00', adjustment: '0.00' }),
    'POST /accounts': (body) => {
      accounts.push(account(GOPAY, body.name, body.type, body.initialBalance));
      return ok(accounts.at(-1));
    },
    [`PATCH /accounts/${BCA}`]: (body) => change(BCA, body),
    [`DELETE /accounts/${BCA}`]: () => {
      accounts.splice(find(BCA), 1);
      return ok({ message: 'Akun dihapus' });
    },
    [`POST /accounts/${BCA}/adjust`]: (body) => change(BCA, { currentBalance: body.actualBalance }),
  };
  return routes;
}
