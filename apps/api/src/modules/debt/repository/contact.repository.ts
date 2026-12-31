import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { contactsTable } from '../schema/contact.schema';
import { splitParticipantsTable } from '../schema/split.schema';
import { findTotalsPerContact } from './debt.repository';

const ownedBy = (userId: string, contactId: string) =>
  and(eq(contactsTable.userId, userId), eq(contactsTable.contactId, contactId));

/** Kontak beserta sisa piutang dan utangnya, urut nama. */
export async function findContacts(userId: string, contactId?: string) {
  // Dua kueri terpisah: bila digabung, PostgreSQL bisa menghitung ulang semua utang untuk setiap kontak.
  const [contacts, totals] = await Promise.all([
    db
      .select({
        contactId: contactsTable.contactId,
        name: contactsTable.name,
        // Pembayar split bill selalu tercatat juga sebagai peserta.
        isParticipant: sql<boolean>`EXISTS (
          SELECT FROM ${splitParticipantsTable} p WHERE p.contact_id = "contacts"."contact_id"
        )`,
      })
      .from(contactsTable)
      .where(and(eq(contactsTable.userId, userId), contactId ? eq(contactsTable.contactId, contactId) : undefined))
      .orderBy(sql`lower(${contactsTable.name})`),
    findTotalsPerContact(userId, contactId),
  ]);
  const totalOf = new Map(totals.map((total) => [total.contactId, total]));
  return contacts.map(({ isParticipant, ...contact }) => {
    const total = totalOf.get(contact.contactId);
    return {
      ...contact,
      receivable: total?.receivable ?? '0.00',
      payable: total?.payable ?? '0.00',
      isUsed: isParticipant || total !== undefined,
    };
  });
}

export type ContactView = Awaited<ReturnType<typeof findContacts>>[number];

export async function insertContact(userId: string, name: string): Promise<string> {
  const [contact] = await db.insert(contactsTable).values({ userId, name }).returning();
  return contact.contactId;
}

export async function renameContact(userId: string, contactId: string, name: string): Promise<boolean> {
  const rows = await db.update(contactsTable).set({ name }).where(ownedBy(userId, contactId)).returning();
  return rows.length > 0;
}

export async function deleteContact(userId: string, contactId: string): Promise<boolean> {
  const rows = await db.delete(contactsTable).where(ownedBy(userId, contactId)).returning();
  return rows.length > 0;
}

/** Memastikan kontak tidak terhapus sampai transaksi database selesai. */
export async function lockContacts(userId: string, contactIds: string[], tx: DbExecutor) {
  return tx
    .select()
    .from(contactsTable)
    .where(and(eq(contactsTable.userId, userId), inArray(contactsTable.contactId, contactIds)))
    .orderBy(asc(contactsTable.contactId))
    .for('key share');
}
