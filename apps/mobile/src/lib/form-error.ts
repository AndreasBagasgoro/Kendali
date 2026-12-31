import { ApiError } from './api-error';

/** Pesan per nama kolom. `form` untuk pesan yang bukan milik satu kolom. */
export type FormErrors = Partial<Record<string, string>>;

const fieldOf: Record<string, string> = {
  EMAIL_TAKEN: 'email',
  WRONG_PASSWORD: 'oldPassword',
  CATEGORY_EXISTS: 'name',
  CONTACT_EXISTS: 'name',
  PAYMENT_TOO_LARGE: 'amount',
  DATE_BEFORE_DEBT: 'txDate',
};

export function formError(error: unknown): FormErrors {
  if (!(error instanceof ApiError)) return { form: 'Terjadi kesalahan. Coba lagi.' };
  if (error.code === 'INVALID_CREDENTIALS') {
    // Kedua kolom ditandai, tetapi pesannya cukup sekali di atas formulir.
    return { form: error.message, email: '', password: '' };
  }
  return { [fieldOf[error.code] ?? 'form']: error.message };
}
