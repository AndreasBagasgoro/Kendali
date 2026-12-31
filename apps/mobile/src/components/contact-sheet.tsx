import { contactSchema } from '@kendali/shared-schema';
import { ScrollView, Text } from 'react-native';
import { type Contact, createContact, findByName } from '@/lib/debts';
import { formatMoney, isZero, subtractMoney } from '@/lib/money';
import { useForm } from '@/lib/use-form';
import { Button } from './button';
import { ItemRow } from './list';
import { Sheet } from './sheet';
import { TextField } from './text-field';

/** "Piutang Rp200.000", setelah dikurangi utang ke orang yang sama. */
function balanceOf({ receivable, payable, isUsed }: Contact): string {
  const net = subtractMoney(receivable, payable);
  if (!isZero(net)) return `${net.startsWith('-') ? 'Utang' : 'Piutang'} ${formatMoney(net.replace('-', ''))}`;
  if (!isZero(receivable)) return 'Impas';
  return isUsed ? 'Sudah lunas' : 'Belum ada catatan';
}

interface ContactPickerProps {
  contacts: Contact[];
  value: string;
  onSelect: (contactId: string) => void;
}

function ContactPicker({ contacts, value, onSelect }: ContactPickerProps) {
  const form = useForm(contactSchema, { name: '' }, async ({ name }) => {
    const known = findByName(contacts, name);
    onSelect((known ?? (await createContact(name))).contactId);
  });
  const typed = form.values.name.trim();
  const matches = contacts.filter(({ name }) => name.toLowerCase().includes(typed.toLowerCase()));
  const { error, ...field } = form.field('name');
  return (
    <>
      <TextField
        label="Cari atau tulis nama baru"
        autoCapitalize="words"
        autoCorrect={false}
        autoFocus={contacts.length === 0}
        maxLength={100}
        returnKeyType="done"
        onSubmitEditing={form.submit}
        error={error ?? form.errors.form}
        {...field}
      />
      <ScrollView bounces={false} keyboardShouldPersistTaps="handled" className="shrink grow-0">
        {typed !== '' && !findByName(contacts, typed) && (
          <ItemRow icon="plus" name={`Tambah ${typed}`} detail="Teman baru" onPress={form.submit} />
        )}
        {typed === '' && contacts.length === 0 && (
          <Text className="font-regular text-body text-ink-soft">Tulis nama teman pertamamu.</Text>
        )}
        {matches.map((contact) => (
          <ItemRow
            key={contact.contactId}
            person={contact.name}
            name={contact.name}
            detail={contact.contactId === value ? 'Dipilih' : balanceOf(contact)}
            isSelected={contact.contactId === value}
            onPress={() => onSelect(contact.contactId)}
          />
        ))}
      </ScrollView>
    </>
  );
}

/** Lembar untuk memilih teman, atau menambah yang baru tanpa meninggalkan formulirnya. */
export function ContactSheet({ isOpen, onClose, ...picker }: ContactPickerProps & { isOpen: boolean; onClose: () => void }) {
  return (
    <Sheet isOpen={isOpen} title="Pilih teman" onClose={onClose}>
      <ContactPicker {...picker} />
      <Button variant="secondary" title="Batal" onPress={onClose} />
    </Sheet>
  );
}
