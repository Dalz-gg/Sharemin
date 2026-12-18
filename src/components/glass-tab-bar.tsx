/**
 * 下のタブバー（すりガラスの、角の丸い浮いたバー）
 * ・iOS 26 以降：本物の「Liquid Glass」（expo-glass-effect）
 * ・それより前の iOS と Web：ぼかし（expo-blur）＋テーマの色をうすく重ねる
 * ・Android：テーマの色を少し透かして重ねる
 * 選んだタブの後ろの丸い札が、横にすっとすべって動く（大きくなったり縮んだりはしない）。
 */
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Tabs } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ComponentProps } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type IconName } from '@/components/ui';
import { Radius, softShadow } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { useAppTheme } from '@/lib/theme-context';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** バーの高さ */
const BAR_HEIGHT = 62;
/** バーの外側の、左右と下のすき間 */
const SIDE_GAP = 16;

/** 画面の下のふちから、バーの下までの距離 */
function useBarBottom() {
  const insets = useSafeAreaInsets();
  return insets.bottom > 0 ? Math.max(insets.bottom - 8, 8) : 12;
}

/** タブの中の画面の下に空けておく高さ（バーに隠れないように） */
export function useTabBarInset() {
  return useBarBottom() + BAR_HEIGHT + 12;
}

/** 右上の数（未読など）をタブごとに渡す */
export const TabBadgeContext = createContext<Record<string, string | undefined>>({});

/** タブのアイコン（選んでいるときは塗りつぶしの形にする） */
export function tabIcon(name: IconName) {
  function TabIcon({ focused, color, size }: { focused: boolean; color: ColorValue; size: number }) {
    const filled = focused ? (name.replace('-outline', '') as IconName) : name;
    return <Ionicons name={filled} color={color as string} size={size} />;
  }
  return TabIcon;
}

const timing = { duration: 220, easing: Easing.out(Easing.cubic) };

export function GlassTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const theme = useTheme();
  const fonts = useFontNames();
  const { scheme } = useAppTheme();
  const badges = useContext(TabBadgeContext);
  const bottom = useBarBottom();
  const [width, setWidth] = useState(0);
  const [keyboard, setKeyboard] = useState(false);

  const count = state.routes.length;
  const itemWidth = width > 0 ? (width - 8) / count : 0;
  const position = useSharedValue(state.index);
  useEffect(() => {
    position.set(withTiming(state.index, timing));
  }, [state.index, position]);
  const pill = useAnimatedStyle(() => ({
    width: itemWidth,
    transform: [{ translateX: position.get() * itemWidth }],
  }));

  // 文字を打つ間（キーボードが出ている間）はバーを隠す
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setKeyboard(true),
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setKeyboard(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (keyboard) return null;

  return (
    <View pointerEvents="box-none" style={[styles.outer, { bottom }]}>
      {/* 影は外側に付ける（内側は角で切り抜くので、影まで切れてしまう） */}
      <View style={[styles.shadow, softShadow(theme.shadow, 2)]}>
      <View
        accessibilityRole="tablist"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[styles.bar, { borderColor: theme.border }]}>
        <GlassBackground scheme={scheme} surface={theme.surface} />
        {itemWidth > 0 && (
          <Animated.View pointerEvents="none" style={[styles.pill, { backgroundColor: theme.primarySoft }, pill]} />
        )}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const color = focused ? theme.primary : theme.textSecondary;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const badge = badges[route.name];
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              <View>
                {options.tabBarIcon?.({ focused, color, size: 23 })}
                {badge && (
                  <View style={[styles.badge, { backgroundColor: theme.danger, borderColor: theme.surface }]}>
                    <Text style={[styles.badgeText, { color: '#FFFFFF', fontFamily: fonts.bold }]}>{badge}</Text>
                  </View>
                )}
              </View>
              <Text numberOfLines={1} style={[styles.label, { color, fontFamily: fonts.bold }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      </View>
    </View>
  );
}

/** すりガラスの下地 */
function GlassBackground({ scheme, surface }: { scheme: 'light' | 'dark'; surface: string }) {
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
    return <GlassView style={StyleSheet.absoluteFill} glassEffectStyle="regular" colorScheme={scheme} />;
  }
  if (Platform.OS === 'android') {
    return <View style={[StyleSheet.absoluteFill, { backgroundColor: `${surface}F2` }]} />;
  }
  return (
    <>
      <BlurView
        style={StyleSheet.absoluteFill}
        intensity={60}
        tint={
          Platform.OS === 'ios'
            ? scheme === 'dark'
              ? 'systemChromeMaterialDark'
              : 'systemChromeMaterialLight'
            : scheme
        }
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `${surface}B3` }]} />
    </>
  );
}

const styles = StyleSheet.create({
  outer: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: SIDE_GAP },
  shadow: {
    width: '100%',
    maxWidth: 520,
    height: BAR_HEIGHT,
    borderRadius: Radius.pill,
    borderCurve: 'continuous',
  },
  bar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderRadius: Radius.pill,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  pill: {
    position: 'absolute',
    left: 4,
    top: 5,
    bottom: 5,
    borderRadius: Radius.pill,
    borderCurve: 'continuous',
  },
  item: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', gap: 1 },
  pressed: { opacity: 0.6 },
  label: { fontSize: 10, lineHeight: 13 },
  badge: {
    position: 'absolute',
    top: -5,
    left: 14,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, lineHeight: 13 },
});
