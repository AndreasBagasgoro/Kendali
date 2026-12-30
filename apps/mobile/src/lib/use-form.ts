import { useRef, useState } from 'react';
import type { z } from 'zod';
import { type FormErrors, formError } from './form-error';
import { validate } from './validate';

/** Menjalankan satu tindakan ke server pada satu waktu dan menyimpan pesan kesalahannya. */
export function useAction() {
  const [errors, setErrors] = useState<FormErrors>({});
  const [isBusy, setBusy] = useState(false);
  // State baru terbaca setelah layar digambar ulang; ref mencegah kiriman ganda sebelum itu.
  const isRunning = useRef(false);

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
  return { errors, setErrors, isBusy, run };
}

/** Isian teks, pemeriksaan dengan skema, dan pengiriman satu kali untuk sebuah formulir. */
export function useForm<S extends z.ZodTypeAny, K extends string>(
  schema: S,
  initial: Record<K, string>,
  send: (data: z.output<S>) => Promise<unknown>,
) {
  const [values, setValues] = useState(initial);
  const { errors, setErrors, isBusy, run } = useAction();

  /** Mengubah beberapa isian sekaligus; pesan kesalahannya ikut hilang. */
  function change(changes: Partial<Record<K, string>>) {
    setValues((current) => ({ ...current, ...changes }));
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([name]) => !(name in changes))),
    );
  }

  return {
    values,
    change,
    errors,
    isBusy,
    run,
    field: (name: K) => ({
      value: values[name],
      error: errors[name],
      onChangeText: (value: string) => change({ [name]: value } as Partial<Record<K, string>>),
    }),
    async submit() {
      const { data, errors: invalid } = validate(schema, values);
      if (invalid) return setErrors(invalid);
      await run(() => send(data));
    },
  };
}
