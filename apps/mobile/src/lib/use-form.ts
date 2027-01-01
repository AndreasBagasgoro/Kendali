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

/** Isian, pemeriksaan dengan skema, dan pengiriman satu kali untuk sebuah formulir. */
export function useForm<S extends z.ZodTypeAny, V extends Record<string, unknown>>(
  schema: S,
  initial: V,
  send: (data: z.output<S>) => Promise<unknown>,
) {
  const [values, setValues] = useState(initial);
  const { errors, setErrors, isBusy, run } = useAction();

  /**
   * Mengubah beberapa isian sekaligus; pesan kesalahannya ikut hilang. Pakai fungsi bila isian barunya
   * bergantung pada yang lama dan bisa dipanggil setelah menunggu server.
   */
  function change(update: Partial<V> | ((current: V) => Partial<V>)) {
    const apply = typeof update === 'function' ? update : () => update;
    setValues((current) => ({ ...current, ...apply(current) }));
    const changes = apply(values);
    // Kesalahan di dalam sebuah isian bernama misalnya "schedule.days".
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([name]) => !(name.split('.')[0] in changes))),
    );
  }

  return {
    values,
    change,
    errors,
    isBusy,
    run,
    /** Untuk isian teks. */
    field: <K extends keyof V & string>(name: K) => ({
      value: values[name],
      error: errors[name],
      onChangeText: (value: string) => change({ [name]: value } as unknown as Partial<V>),
    }),
    async submit() {
      const { data, errors: invalid } = validate(schema, values);
      if (invalid) return setErrors(invalid);
      await run(() => send(data));
    },
  };
}
