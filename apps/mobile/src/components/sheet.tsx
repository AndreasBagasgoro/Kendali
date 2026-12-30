import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface SheetProps {
  isOpen: boolean;
  title?: string;
  /** Tombol kembali Android dan sentuhan di area gelap. */
  onClose: () => void;
  children: ReactNode;
}

/** Lembar yang muncul dari bawah layar. */
export function Sheet({ isOpen, title, onClose, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior="padding"
        accessibilityViewIsModal
        className="flex-1 justify-end bg-[#071B38]/55"
      >
        {/* Pembaca layar memakai tombol di dalam lembar. */}
        <Pressable accessible={false} onPress={onClose} className="min-h-16 flex-1" />
        <View
          className="shrink gap-3 rounded-t-[36px] bg-[#F3F6FD] px-5 pt-8"
          style={{ paddingBottom: insets.bottom + 28 }}
        >
          {title && (
            <Text accessibilityRole="header" className="font-strong text-heading text-ink">
              {title}
            </Text>
          )}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
