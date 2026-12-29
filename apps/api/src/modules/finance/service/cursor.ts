import { dateSchema } from '@kendali/shared-schema';
import { AppError } from '../../../core/errors/app-error';
import { isUuid } from '../../../core/validation/is-uuid';
import type { Position } from '../repository/transaction.repository';

const time = /^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]\.[0-9]{6}$/;

export const encodeCursor = ({ txDate, createdAt, transactionId }: Position): string =>
  Buffer.from([txDate, createdAt, transactionId].join('|')).toString('base64url');

/** Penanda halaman datang dari luar, jadi setiap bagiannya diperiksa sebelum sampai ke database. */
export function decodeCursor(cursor: string): Position {
  const [txDate = '', createdAt = '', transactionId = ''] = Buffer.from(cursor, 'base64url').toString().split('|');
  const [createdDate, createdTime = ''] = createdAt.split('T');
  const isValid =
    dateSchema.safeParse(txDate).success &&
    dateSchema.safeParse(createdDate).success &&
    time.test(createdTime) &&
    isUuid(transactionId);
  if (!isValid) throw new AppError(400, 'VALIDATION_ERROR', 'Penanda halaman tidak valid');
  return { txDate, createdAt, transactionId };
}
