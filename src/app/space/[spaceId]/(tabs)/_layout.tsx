import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Spring } from '@/components/motion';
import { AppText, IconButton, SpaceBadge, type IconName } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { useSpace } from '@/lib/space-context';
import { useTalkUnreadCount } from '@/lib/talk';

function tabIcon(name: IconName) {
  function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <BouncyIcon name={name} color={color as string} size={size - 2} focused={focused} />;
  }
  return TabIcon;
}

/** 選んだタブのアイコンが、ぽんっと少し大きくなる。上に朱の線 */
function BouncyIcon({
  name,
  color,
  size,
  focused,
  badge,
}: {
  name: IconName;
  color: string;
  size: number;
  focused: boolean;
  /** 右上に出す数（未読など） */
  badge?: string;
}) {
  const theme = useTheme();
  const fonts = useFontNames();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!focused) return;
    scale.set(withSequence(withTiming(1.18, { duration: 120 }), withSpring(1, Spring)));
  }, [focused, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <View style={styles.iconWrap}>
      {focused && <View style={[styles.indicator, { backgroundColor: theme.primary }]} />}
      <Animated.View style={animated}>
        <Ionicons name={focused ? (name.replace('-outline', '') as IconName) : name} color={color} size={size} />
      </Animated.View>
      {badge && (
        <View style={[styles.badge, { backgroundColor: theme.danger, borderColor: theme.background }]}>
          <Text style={[styles.badgeText, { color: theme.onPrimary, fontFamily: fonts.mono }]}>{badge}</Text>
        </View>
      )}
    </View>
  );
}

/** スペースの中の 5 つのタブ */
export default function SpaceTabsLayout() {
  const theme = useTheme();
  const fonts = useFontNames();
  const { space, spaceId } = useSpace();
  // トークの未読の数（タブに赤い数字で出す）
  const talkUnread = useTalkUnreadCount(spaceId);

  return (
    <Tabs
      screenOptions={{
        // タブを切り替えたとき、画面がふわっと入れ替わる
        animation: 'fade',
        tabBarActiveTintColor: theme.text,
        tabBarInactiveTintColor: theme.textTertiary,
        tabBarStyle: { backgroundColor: theme.background, borderTopColor: theme.line, borderTopWidth: 1 },
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 14 },
        headerStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: theme.background },
        headerTitleAlign: 'left',
        headerTitle: () => (
          <View style={styles.title}>
            {space && <SpaceBadge icon={space.icon} color={space.color} size={30} />}
            <AppText variant="title" style={styles.titleText} numberOfLines={1}>
              {space?.name}
            </AppText>
          </View>
        ),
        headerLeft: () => (
          <IconButton name="chevron-back" label="スペース一覧に戻る" onPress={() => router.dismissTo('/')} />
        ),
        headerRight: () => (
          <IconButton
            name="settings-outline"
            label="スペース設定"
            onPress={() => router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } })}
          />
        ),
        headerLeftContainerStyle: styles.headerSide,
        headerRightContainerStyle: styles.headerSide,
      }}>
      <Tabs.Screen name="index" options={{ title: 'ホーム', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="lists" options={{ title: 'リスト', tabBarIcon: tabIcon('list-outline') }} />
      <Tabs.Screen name="calendar" options={{ title: 'カレンダー', tabBarIcon: tabIcon('calendar-outline') }} />
      <Tabs.Screen name="notes" options={{ title: 'ノート', tabBarIcon: tabIcon('book-outline') }} />
      <Tabs.Screen
        name="talk"
        options={{
          title: 'トーク',
          // 未読の数は、アイコンの右上に四角いバッジで出す
          tabBarIcon: ({ color, size, focused }) => (
            <BouncyIcon
              name="chatbubbles-outline"
              color={color as string}
              size={size - 2}
              focused={focused}
              badge={talkUnread > 0 ? (talkUnread > 99 ? '99+' : String(talkUnread)) : undefined}
            />
          ),
          tabBarAccessibilityLabel: talkUnread > 0 ? `トーク、未読 ${talkUnread} 件` : 'トーク',
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, maxWidth: 260 },
  titleText: { fontSize: 17, lineHeight: 24 },
  iconWrap: { alignItems: 'center', justifyContent: 'center' },
  indicator: { position: 'absolute', top: -7, width: 22, height: 3 },
  badge: {
    position: 'absolute',
    top: -6,
    left: '60%',
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, lineHeight: 13 },
  headerSide: { paddingHorizontal: Spacing.one },
});
