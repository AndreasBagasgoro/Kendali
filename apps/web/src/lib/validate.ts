import type { z } from 'zod'

export type FieldErrors = Partial<Record<string, string>>

/** Memeriksa isian dengan skema yang sama dengan API: satu pesan untuk setiap kolom. */
export function validate<S extends z.ZodTypeAny>(
  schema: S,
  input: unknown,
): { data: z.output<S>; errors: null } | { data: null; errors: FieldErrors } {
  const result = schema.safeParse(input)
  if (result.success) return { data: result.data, errors: null }

  const errors: FieldErrors = {}
  for (const issue of result.error.issues) errors[issue.path.join('.')] ??= issue.message
  return { data: null, errors }
}
