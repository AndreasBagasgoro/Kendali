import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/database/client';
import {
  accountsTable,
  contactsTable,
  debtPaymentsTable,
  debtsTable,
  splitBillsTable,
  splitParticipantsTable,
  transactionsTable,
  usersTable,
} from '../src/core/database/schema';
import { createNewUser } from '../src/modules/users';
import { resetDb } from './db';

const UNIQUE = '23505';
const FOREIGN_KEY = '23503';
const CHECK = '23514';
const txDate = '2026-12-20';

async function errorCode(query: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await query;
  } catch (error) {
    return (error as { cause?: { code?: string } }).cause?.code;
  }
}

let userId: string;
let accountId: string;
let contactId: string;

const contact = (name: string, owner = userId) => db.insert(contactsTable).values({ userId: owner, name }).returning();
const debt = (change: Partial<typeof debtsTable.$inferInsert> = {}) =>
  db.insert(debtsTable).values({ userId, contactId, direction: 'receivable', amount: '100', txDate, ...change }).returning();
const split = (change: Partial<typeof splitBillsTable.$inferInsert> = {}) =>
  db.insert(splitBillsTable).values({ userId, title: 'Makan', total: '100', txDate, ...change }).returning();
const transaction = (change: Partial<typeof transactionsTable.$inferInsert>) =>
  db.insert(transactionsTable).values({ userId, type: 'expense', amount: '100', txDate, ...change }).returning();

beforeEach(async () => {
  await resetDb();
  ({ userId } = await createNewUser({ email: 'budi@x.com', name: 'Budi' }));
  [{ accountId }] = await db.insert(accountsTable).values({ userId, name: 'BCA', type: 'bank' }).returning();
  [{ contactId }] = await contact('Sari');
});

describe('kontak', () => {
  it('namanya unik per pengguna tanpa membedakan huruf besar', async () => {
    expect(await errorCode(contact('sari'))).toBe(UNIQUE);
    const other = await createNewUser({ email: 'sari@x.com', name: 'Sari' });
    expect(await errorCode(contact('Sari', other.userId))).toBeUndefined();
  });

  it('yang dipakai utang tidak bisa dihapus', async () => {
    await debt();
    expect(await errorCode(db.delete(contactsTable).where(eq(contactsTable.contactId, contactId)))).toBe(FOREIGN_KEY);
  });
});

describe('utang', () => {
  it('nominal harus lebih dari 0 dan jatuh tempo tidak sebelum tanggalnya', async () => {
    expect(await errorCode(debt({ amount: '0' }))).toBe(CHECK);
    expect(await errorCode(debt({ dueDate: '2026-12-19' }))).toBe(CHECK);
    expect(await errorCode(debt({ dueDate: txDate }))).toBeUndefined();
  });

  it('pembayaran harus lebih dari 0, dan kode permintaan unik', async () => {
    const clientRequestId = randomUUID();
    const [{ debtId }] = await debt({ clientRequestId });
    expect(await errorCode(debt({ clientRequestId }))).toBe(UNIQUE);

    const pay = (amount: string) =>
      db.insert(debtPaymentsTable).values({ userId, debtId, kind: 'payment', amount, txDate, clientRequestId });
    expect(await errorCode(pay('0'))).toBe(CHECK);
    expect(await errorCode(pay('5'))).toBeUndefined();
    expect(await errorCode(pay('5'))).toBe(UNIQUE);
  });
});

describe('split bill', () => {
  it('satu baris per kontak dan satu baris untuk saya', async () => {
    const [{ splitBillId }] = await split();
    const add = (who: string | null, amount = '50') =>
      db.insert(splitParticipantsTable).values({ userId, splitBillId, contactId: who, amount });
    expect(await errorCode(add(null, '0'))).toBeUndefined();
    expect(await errorCode(add(null))).toBe(UNIQUE);
    expect(await errorCode(add(contactId, '-1'))).toBe(CHECK);
    expect(await errorCode(add(contactId))).toBeUndefined();
    expect(await errorCode(add(contactId))).toBe(UNIQUE);
  });

  it('total harus lebih dari 0, dan kode permintaan unik', async () => {
    const clientRequestId = randomUUID();
    expect(await errorCode(split({ total: '0' }))).toBe(CHECK);
    expect(await errorCode(split({ clientRequestId }))).toBeUndefined();
    expect(await errorCode(split({ clientRequestId }))).toBe(UNIQUE);
  });
});

describe('transaksi', () => {
  it('hanya pemasukan dan pengeluaran yang boleh tanpa akun', async () => {
    for (const type of ['income', 'expense'] as const) {
      expect(await errorCode(transaction({ type }))).toBeUndefined();
    }
    for (const type of ['transfer_out', 'adjustment_in', 'debt_in', 'debt_out'] as const) {
      expect(await errorCode(transaction({ type }))).toBe(CHECK);
      expect(await errorCode(transaction({ type, accountId }))).toBeUndefined();
    }
  });

  it('utang dan split bill tidak bisa dihapus selama transaksinya masih ada', async () => {
    const [{ debtId }] = await debt();
    const [{ splitBillId }] = await split();
    await transaction({ type: 'debt_out', accountId, debtId });
    await transaction({ accountId, splitBillId });
    expect(await errorCode(db.delete(debtsTable).where(eq(debtsTable.debtId, debtId)))).toBe(FOREIGN_KEY);
    expect(await errorCode(db.delete(splitBillsTable).where(eq(splitBillsTable.splitBillId, splitBillId)))).toBe(FOREIGN_KEY);
  });
});

it('menghapus pengguna menghapus seluruh datanya', async () => {
  const [{ splitBillId }] = await split({ payerContactId: contactId });
  await db.insert(splitParticipantsTable).values({ userId, splitBillId, contactId, amount: '100' });
  const [{ debtId }] = await debt({ splitBillId });
  const [{ paymentId }] = await db
    .insert(debtPaymentsTable)
    .values({ userId, debtId, kind: 'payment', amount: '5', txDate })
    .returning();
  await transaction({ type: 'debt_in', accountId, debtId, debtPaymentId: paymentId });
  await transaction({ splitBillId });

  await db.delete(usersTable).where(eq(usersTable.userId, userId));
  for (const table of [contactsTable, debtsTable, debtPaymentsTable, splitBillsTable, splitParticipantsTable, transactionsTable]) {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(table);
    expect(count).toBe(0);
  }
});
