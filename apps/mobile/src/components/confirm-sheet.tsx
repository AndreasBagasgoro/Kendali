import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './button';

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
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={props.isOpen}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={props.onCancel}
    >
      <View accessibilityViewIsModal className="flex-1 justify-end bg-[#071B38]/55">
        {/* Menyentuh area gelap sama dengan Batal; pembaca layar memakai tombolnya. */}
        <Pressable accessible={false} onPress={props.onCancel} className="flex-1" />
        <View
          className="gap-3 rounded-t-[36px] bg-[#F3F6FD] px-5 pt-8"
          style={{ paddingBottom: insets.bottom + 28 }}
        >
          <Text accessibilityRole="header" className="font-strong text-heading text-ink">
            {props.title}
          </Text>
          <Text className="mb-2 font-regular text-body text-ink-soft">{props.message}</Text>
          <Button variant={props.tone ?? 'danger'} title={props.confirmTitle} onPress={props.onConfirm} />
          <Button variant="secondary" title="Batal" onPress={props.onCancel} />
        </View>
      </View>
    </Modal>
  );
}
