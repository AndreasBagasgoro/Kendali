const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const NUMERIC_OUT_OF_RANGE = '22003';

function hasCode(error: unknown, code: string): boolean {
  if (!(error instanceof Error)) return false;
  if ('code' in error && error.code === code) return true;
  return hasCode(error.cause, code);
}

export const isUniqueViolation = (error: unknown) => hasCode(error, UNIQUE_VIOLATION);

/** Data masih dipakai oleh, atau merujuk ke, data lain. */
export const isForeignKeyViolation = (error: unknown) => hasCode(error, FOREIGN_KEY_VIOLATION);

/** Hasil perhitungan melebihi batas kolom numeric. */
export const isNumericOverflow = (error: unknown) => hasCode(error, NUMERIC_OUT_OF_RANGE);
