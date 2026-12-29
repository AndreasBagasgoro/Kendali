import type { z } from 'zod';
import { AppError } from '../errors/app-error';

/** PostgreSQL tidak bisa menyimpan karakter NUL di dalam teks. */
function hasNullCharacter(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('\0');
  return typeof value === 'object' && value !== null && Object.values(value).some(hasNullCharacter);
}

export function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.output<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new AppError(400, 'VALIDATION_ERROR', result.error.issues[0].message);
  }
  if (hasNullCharacter(result.data)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Teks berisi karakter yang tidak didukung');
  }
  return result.data;
}