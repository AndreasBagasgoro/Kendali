import { useRef, useState } from 'react';
import type { z } from 'zod';
import { type FormErrors, formError } from './form-error';
import { validate } from './validate';

/** Isian teks, pemeriksaan dengan skema, dan pengiriman satu kali untuk sebuah formulir. */
export function useForm<S extends z.ZodTypeAny, K extends string>(
  schema: S,
  initial: Record<K, string>,
  send: (data: z.output<S>) => Promise<unknown>,
) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isBusy, setBusy] = useState(false);
  // State baru terbaca setelah layar digambar ulang; ref mencegah kiriman ganda sebelum itu.
  const isRunning = useRef(false);

  /** Menjalankan satu tindakan dan menampilkan kesalahannya di formulir. */
  async function run(action: () => Promise<unknown>) {
    if (isRunning.current) return;
    isRunning.current = true;
    setErrors({});
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setErrors(formError(error));
    } finally {
      isRunning.current = false;
      setBusy(false);
    }
  }

  return {
    errors,
    isBusy,
    run,
    field: (name: K) => ({
      value: values[name],
      error: errors[name],
      onChangeText: (value: string) => setValues((current) => ({ ...current, [name]: value })),
    }),
    async submit() {
      const { data, errors: invalid } = validate(schema, values);
      if (invalid) return setErrors(invalid);
      await run(() => send(data));
    },
  };
}
