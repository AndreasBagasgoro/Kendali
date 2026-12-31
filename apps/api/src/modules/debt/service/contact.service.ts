import type { ContactInput } from '@kendali/shared-schema';
import type { DbExecutor } from '../../../core/database/client';
import { isForeignKeyViolation, isUniqueViolation } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';
import { isUuid } from '../../../core/validation/is-uuid';
import * as repo from '../repository/contact.repository';
import { findDebtsOfContact } from '../repository/debt.repository';

const notFound = () => new AppError(404, 'CONTACT_NOT_FOUND', 'Teman tidak ditemukan');

function rethrow(error: unknown): never {
  if (isUniqueViolation(error)) throw new AppError(409, 'CONTACT_EXISTS', 'Teman dengan nama ini sudah ada');
  if (isForeignKeyViolation(error)) {
    throw new AppError(409, 'CONTACT_IN_USE', 'Teman ini sudah punya catatan, jadi tidak bisa dihapus');
  }
  throw error;
}

/** Mengunci kontak milik pengguna; satu saja tidak ditemukan berarti gagal. */
export async function lockContacts(userId: string, contactIds: string[], tx: DbExecutor): Promise<void> {
  const contacts = await repo.lockContacts(userId, contactIds, tx);
  if (contacts.length !== new Set(contactIds).size) throw notFound();
}

export const getContacts = (userId: string) => repo.findContacts(userId);

async function findContact(userId: string, contactId: string): Promise<repo.ContactView> {
  const [contact] = await repo.findContacts(userId, contactId);
  if (!contact) throw notFound();
  return contact;
}

export async function getContact(userId: string, contactId: string) {
  if (!isUuid(contactId)) throw notFound();
  const [contact, debts] = await Promise.all([findContact(userId, contactId), findDebtsOfContact(userId, contactId)]);
  return { ...contact, debts };
}

export async function createContact(userId: string, { name }: ContactInput) {
  return findContact(userId, await repo.insertContact(userId, name).catch(rethrow));
}

export async function renameContact(userId: string, contactId: string, { name }: ContactInput) {
  if (!isUuid(contactId) || !(await repo.renameContact(userId, contactId, name).catch(rethrow))) throw notFound();
  return findContact(userId, contactId);
}

export async function deleteContact(userId: string, contactId: string): Promise<void> {
  if (!isUuid(contactId) || !(await repo.deleteContact(userId, contactId).catch(rethrow))) throw notFound();
}
