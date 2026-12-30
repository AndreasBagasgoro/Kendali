import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gradient } from './gradients';
import { Icon, type IconName } from './icons';

const tabs: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Hari ini', icon: 'home' },
  money: { label: 'Uang', icon: 'money' },
  habits: { label: 'Habit', icon: 'habit' },
  settings: { label: 'Pengaturan', icon: 'settings' },
};

/** Bilah melayang berbentuk pil, dengan tombol catat di kanannya. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-0 flex-row items-center justify-center gap-2"
      style={{ bottom: Math.max(insets.bottom, 12) + 12 }}
    >
      <View
        accessibilityRole="tablist"
        className="flex-row rounded-full border border-white bg-[#F6F9FE] p-1"
        style={{ boxShadow: '0 10px 24px -6px rgba(11,42,85,0.28)' }}
      >
        {state.routes.map((route, index) => {
          const tab = tabs[route.name];
          if (!tab) return null;
          const isActive = state.index === index;
          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isActive && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={onPress}
              className="min-h-14 min-w-[54px] items-center justify-center gap-0.5 rounded-full px-1"
            >
              {isActive && <Gradient name="action" radius={999} />}
              <Icon name={tab.icon} color={isActive ? '#FFFFFF' : '#0F2544'} />
              <Text
                maxFontSizeMultiplier={1.2}
                className={`font-strong text-tab ${isActive ? 'text-white' : 'text-ink'}`}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Catat transaksi"
        onPress={() => router.push('/transaction/new')}
        className="h-16 w-16 items-center justify-center rounded-full border border-white active:opacity-80"
        style={{ boxShadow: '0 10px 24px -6px rgba(11,42,85,0.28)' }}
      >
        <Gradient name="action" radius={999} />
        <Icon name="plus" color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
