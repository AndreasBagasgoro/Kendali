import type { z } from 'zod';

type Result<T> =
  | { data: T; errors: null }
  | { data: null; errors: Partial<Record<string, string>> };

/** Memeriksa isian dengan skema yang sama dengan API: satu pesan untuk setiap kolom. */
export function validate<S extends z.ZodTypeAny>(schema: S, input: unknown): Result<z.output<S>> {
  const result = schema.safeParse(input);
  if (result.success) return { data: result.data, errors: null };

  const errors: Partial<Record<string, string>> = {};
  for (const issue of result.error.issues) {
    errors[issue.path.join('.')] ??= issue.message;
  }
  return { data: null, errors };
}
