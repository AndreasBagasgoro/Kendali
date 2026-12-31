import { contactSchema } from '@kendali/shared-schema';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { DebtRow } from '@/components/debt-row';
import { ErrorMessage } from '@/components/error-message';
import { Group, Row, SectionTitle } from '@/components/list';
import { RecordFallback } from '@/components/record-fallback';
import { ReminderRow } from '@/components/reminder-row';
import { BackHeader, Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { SummaryPanel } from '@/components/summary-panel';
import { TextField } from '@/components/text-field';
import { type ContactDetail, deleteContact, isSettled, renameContact } from '@/lib/debts';
import { isZero, subtractMoney } from '@/lib/money';
import { useContact, useProfile, useToday } from '@/lib/queries';
import { useAction, useForm } from '@/lib/use-form';

function RenameForm({ contact, onDone }: { contact: ContactDetail; onDone: () => void }) {
  const form = useForm(contactSchema, { name: contact.name }, async ({ name }) => {
    await renameContact(contact.contactId, name);
    onDone();
  });
  return (
    <>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Nama"
        autoFocus
        autoCapitalize="words"
        maxLength={100}
        returnKeyType="done"
        onSubmitEditing={form.submit}
        {...form.field('name')}
      />
      <Button title="Simpan" busy={form.isBusy} onPress={form.submit} />
      <Button variant="secondary" title="Batal" onPress={onDone} />
    </>
  );
}

function ContactView({ contact, today }: { contact: ContactDetail; today: string }) {
  const router = useRouter();
  const { errors, isBusy, run } = useAction();
  const [sheet, setSheet] = useState<'rename' | 'delete'>();
  const close = () => setSheet(undefined);
  const { contactId, name, receivable, payable, debts, isUsed } = contact;
  const net = subtractMoney(receivable, payable);
  const open = debts.filter((debt) => !isSettled(debt));
  const paid = debts.filter(isSettled);
  const toCollect = open.filter((debt) => debt.direction === 'receivable');
  const balance = isZero(net)
    ? 'Tidak ada selisih'
    : net.startsWith('-')
      ? `Kamu berutang ke ${name}`
      : `${name} berutang padamu`;

  return (
    <Screen
      isDense
      header={
        <View className="pb-5">
          <BackHeader title={name} isTight />
          <SummaryPanel
            label={balance}
            total={net.replace('-', '')}
            figures={[
              { label: 'Piutang', amount: receivable },
              { label: 'Utang', amount: payable },
            ]}
          />
        </View>
      }
    >
      <ErrorMessage message={errors.form} />
      <View>
        <SectionTitle title="Belum lunas" />
        {open.length === 0 && (
          <Text className="font-regular text-body text-ink-soft">Tidak ada yang perlu dilunasi.</Text>
        )}
        {open.map((debt) => (
          <DebtRow key={debt.debtId} debt={debt} today={today} isOwnScreen />
        ))}
      </View>
      {paid.length > 0 && (
        <View>
          <SectionTitle title="Sudah lunas" />
          {paid.map((debt) => (
            <DebtRow key={debt.debtId} debt={debt} today={today} isOwnScreen />
          ))}
        </View>
      )}
      <Group>
        {toCollect.length > 0 && <ReminderRow name={name} debts={toCollect} today={today} />}
        <Row name="Ubah nama" icon="next" onPress={() => setSheet('rename')} />
        {!isUsed && (
          <Row name="Hapus teman" icon="next" tone="danger" isBusy={isBusy} onPress={() => setSheet('delete')} />
        )}
      </Group>
      <Sheet isOpen={sheet === 'rename'} title="Ubah nama teman" onClose={close}>
        <RenameForm contact={contact} onDone={close} />
      </Sheet>
      <ConfirmSheet
        isOpen={sheet === 'delete'}
        title={`Hapus ${name}?`}
        message="Teman ini belum punya catatan, jadi tidak ada riwayat yang hilang."
        confirmTitle="Hapus"
        onConfirm={() => {
          close();
          void run(async () => {
            await deleteContact(contactId);
            router.back();
          });
        }}
        onCancel={close}
      />
    </Screen>
  );
}

export default function ContactPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useProfile();
  const contact = useContact(id);
  const today = useToday();
  if (contact.data && today) return <ContactView contact={contact.data} today={today} />;
  return <RecordFallback title="Teman" record={contact} others={[profile]} />;
}
