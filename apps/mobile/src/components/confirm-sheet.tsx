import { Text } from 'react-native';
import { Button } from './button';
import { Sheet } from './sheet';

interface ConfirmSheetProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmTitle: string;
  /** `primary` untuk tindakan yang bisa dibatalkan lagi. */
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/** Konfirmasi untuk tindakan yang berakibat besar. */
export function ConfirmSheet(props: ConfirmSheetProps) {
  return (
    <Sheet isOpen={props.isOpen} title={props.title} onClose={props.onCancel}>
      <Text className="mb-2 font-regular text-body text-ink-soft">{props.message}</Text>
      <Button variant={props.tone ?? 'danger'} title={props.confirmTitle} onPress={props.onConfirm} />
      <Button variant="secondary" title="Batal" onPress={props.onCancel} />
    </Sheet>
  );
}
