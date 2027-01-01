import { contactSchema } from '@kendali/shared-schema';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { type Contact, createContact, findByName } from '@/lib/debts';
import { formatMoney, isZero, subtractMoney } from '@/lib/money';
import { useForm } from '@/lib/use-form';
import { Button } from './button';
import { Icon } from './icons';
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
  values: string[];
  /** Untuk pilihan banyak, dipanggil saat ditambah maupun dilepas. */
  onSelect: (contactId: string) => void;
  /** Lembar tetap terbuka setelah memilih. */
  isMulti?: boolean;
}

function ContactPicker(props: ContactPickerProps & { onAdded: () => void }) {
  const { contacts, values, onSelect, isMulti = false, onAdded } = props;
  const form = useForm(contactSchema, { name: '' }, async ({ name }) => {
    const { contactId } = findByName(contacts, name) ?? (await createContact(name));
    if (!isMulti || !values.includes(contactId)) onSelect(contactId);
    onAdded();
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
        {matches.map((contact) => {
          const isSelected = values.includes(contact.contactId);
          return (
            <ItemRow
              key={contact.contactId}
              person={contact.name}
              name={contact.name}
              detail={isSelected ? 'Dipilih' : balanceOf(contact)}
              isSelected={isSelected}
              onPress={() => onSelect(contact.contactId)}
            >
              {isMulti && isSelected && <Icon name="check" color="#1F3C9A" />}
            </ItemRow>
          );
        })}
      </ScrollView>
    </>
  );
}

/** Lembar untuk memilih teman, atau menambah yang baru tanpa meninggalkan formulirnya. */
export function ContactSheet({ isOpen, onClose, ...picker }: ContactPickerProps & { isOpen: boolean; onClose: () => void }) {
  // Isian namanya dikosongkan setelah satu teman ditambah.
  const [round, setRound] = useState(0);
  return (
    <Sheet isOpen={isOpen} title="Pilih teman" onClose={onClose}>
      <ContactPicker key={round} {...picker} onAdded={() => setRound(round + 1)} />
      <Button
        variant={picker.isMulti ? 'primary' : 'secondary'}
        title={picker.isMulti ? 'Selesai' : 'Batal'}
        onPress={onClose}
      />
    </Sheet>
  );
}
