import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glow, Gradient, PanelArc } from './gradients';
import { Icon } from './icons';

interface ScreenProps {
  /** Isi di atas latar biru. */
  header: ReactNode;
  /** Isi lembar terang. */
  children: ReactNode;
  hasTabBar?: boolean;
  /** Untuk lembar yang isinya daftar: jarak antarbagian lebih rapat. */
  isDense?: boolean;
}

export function Screen({ header, children, hasTabBar = false, isDense = false }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-[#144777]">
      <Gradient name="background" />
      <Glow />
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          bounces={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <View className="px-5" style={{ paddingTop: insets.top + 12 }}>
            {header}
          </View>
          <View
            className={`flex-1 overflow-hidden rounded-t-[36px] px-5 ${isDense ? 'gap-2 pt-5' : 'gap-4 pt-8'}`}
            style={{ paddingBottom: insets.bottom + (hasTabBar ? 112 : 28) }}
          >
            <Gradient name="sheet" />
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Untuk daftar panjang: `children` adalah daftar yang menggulir sendiri di dalam lembar terang. */
export function ListScreen({ header, children }: { header: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-[#144777]">
      <Gradient name="background" />
      <Glow />
      <View className="px-5" style={{ paddingTop: insets.top + 12 }}>
        {header}
      </View>
      <View className="flex-1 overflow-hidden rounded-t-[36px]">
        <Gradient name="sheet" />
        {children}
      </View>
    </View>
  );
}

/** Judul di tengah dengan tombol kembali. `isTight` bila masih ada isian di bawahnya. */
export function BackHeader({ title, isTight = false }: { title: string; isTight?: boolean }) {
  const router = useRouter();
  return (
    <View className={`flex-row items-center gap-2 ${isTight ? 'pb-3' : 'pb-6'}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kembali"
        onPress={() => router.back()}
        className="h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/20 active:bg-white/30"
      >
        <Icon name="back" color="#FFFFFF" />
      </Pressable>
      <Text accessibilityRole="header" className="flex-1 text-center font-strong text-heading text-on-blue">
        {title}
      </Text>
      <View className="w-11" />
    </View>
  );
}

/** Panel tembus pandang di atas latar biru. */
export function GlassPanel({ children, isCompact = false }: { children: ReactNode; isCompact?: boolean }) {
  return (
    <View
      className={`overflow-hidden rounded-[28px] border border-white/25 ${isCompact ? 'px-5 py-[18px]' : 'p-6'}`}
      style={{ boxShadow: '0 16px 32px -8px rgba(6,27,56,0.4)' }}
    >
      <Gradient name="glass" />
      <PanelArc />
      {children}
    </View>
  );
}
