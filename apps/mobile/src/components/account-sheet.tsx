import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import type { Account } from '@/lib/finance';
import { Button } from './button';
import { accountOptions, OptionList } from './option-list';
import { Sheet } from './sheet';

interface AccountSheetProps {
  isOpen: boolean;
  accounts: Account[];
  value: string;
  onSelect: (accountId: string) => void;
  onClose: () => void;
}

/** Lembar untuk memilih akun, atau ajakan menambah akun bila belum ada. */
export function AccountSheet({ isOpen, accounts, value, onSelect, onClose }: AccountSheetProps) {
  const router = useRouter();
  return (
    <Sheet isOpen={isOpen} title="Pilih akun" onClose={onClose}>
      {accounts.length > 0 ? (
        <OptionList options={accountOptions(accounts)} value={value} onSelect={onSelect} />
      ) : (
        <>
          <Text className="font-regular text-body text-ink-soft">Belum ada akun aktif.</Text>
          <Button
            title="Tambah akun"
            onPress={() => {
              onClose();
              router.push('/account/new');
            }}
          />
        </>
      )}
      <Button variant="secondary" title="Batal" onPress={onClose} />
    </Sheet>
  );
}
