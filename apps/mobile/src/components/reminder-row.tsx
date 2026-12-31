import { Share } from 'react-native';
import { type Debt, reminderText } from '@/lib/debts';
import { useAction } from '@/lib/use-form';
import { Row } from './list';
import { FieldError } from './text-field';

/** Membuka lembar berbagi ponsel dengan pesan penagihan; pengguna memilih sendiri aplikasinya. */
export function ReminderRow({ name, debts, today }: { name: string; debts: Debt[]; today: string }) {
  const { errors, isBusy, run } = useAction();
  return (
    <>
      <Row
        name="Kirim pesan penagihan"
        icon="next"
        isBusy={isBusy}
        onPress={() => void run(() => Share.share({ message: reminderText(name, debts, today) }))}
      />
      {errors.form && <FieldError message="Lembar berbagi tidak bisa dibuka." />}
    </>
  );
}
