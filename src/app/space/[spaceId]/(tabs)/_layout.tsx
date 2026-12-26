import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GlassTabBar, TabBadgeContext, tabIcon, useTabBarInset } from '@/components/glass-tab-bar';
import { AppText, IconButton, SpaceBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSpace } from '@/lib/space-context';
import { useTalkUnreadCount } from '@/lib/talk';

/** スペースの中の 6 つのタブ（下のバーはすりガラスの浮いたバー） */
export default function SpaceTabsLayout() {
  const theme = useTheme();
  const { space, spaceId } = useSpace();
  const inset = useTabBarInset();
  // トークの未読の数（タブの右上に出す）
  const talkUnread = useTalkUnreadCount(spaceId);
  const badges = useMemo(
    () => ({ talk: talkUnread > 0 ? (talkUnread > 99 ? '99+' : String(talkUnread)) : undefined }),
    [talkUnread],
  );

  return (
    <TabBadgeContext.Provider value={badges}>
      <Tabs
        tabBar={(props) => <GlassTabBar {...props} />}
        screenOptions={{
          // タブを切り替えたとき、画面がふわっと入れ替わる
          animation: 'fade',
          headerStyle: { backgroundColor: theme.background },
          headerShadowVisible: false,
          // 浮いたバーに隠れないよう、画面の下を空けておく
          sceneStyle: { backgroundColor: theme.background, paddingBottom: inset },
          headerTitleAlign: 'left',
          // スペースの名前（左上）を押すと、スペースの切り替えだけの画面を開く
          headerTitle: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${space?.name ?? 'スペース'}、スペースを切り替える`}
              onPress={() => router.push({ pathname: '/space/[spaceId]/switch', params: { spaceId } })}
              style={({ pressed }) => [styles.title, pressed && styles.pressed]}>
              {space && <SpaceBadge icon={space.icon} color={space.color} photoPath={space.icon_path} size={30} />}
              <AppText variant="title" style={styles.titleText} numberOfLines={1}>
                {space?.name}
              </AppText>
              <Ionicons name="chevron-down" size={16} color={theme.textTertiary} />
            </Pressable>
          ),
          headerRight: () => (
            <View style={styles.headerRight}>
              <IconButton
                name="options-outline"
                label="スペース設定"
                onPress={() => router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } })}
              />
              <IconButton
                name="person-circle-outline"
                label="自分の設定"
                onPress={() => router.push({ pathname: '/space/[spaceId]/my-settings', params: { spaceId } })}
              />
            </View>
          ),
          headerLeftContainerStyle: styles.headerSide,
          headerRightContainerStyle: styles.headerSide,
        }}>
        {/* ホームは、中身がバーの下まで流れてすりガラス越しに見えるよう、下を空けない（ホームの中で空ける） */}
        <Tabs.Screen
          name="index"
          options={{
            title: 'ホーム',
            tabBarIcon: tabIcon('home-outline'),
            sceneStyle: { backgroundColor: theme.background },
          }}
        />
        <Tabs.Screen name="lists" options={{ title: 'リスト', tabBarIcon: tabIcon('list-outline') }} />
        <Tabs.Screen name="calendar" options={{ title: 'カレンダー', tabBarIcon: tabIcon('calendar-outline') }} />
        <Tabs.Screen name="notes" options={{ title: 'ノート', tabBarIcon: tabIcon('book-outline') }} />
        <Tabs.Screen name="album" options={{ title: 'アルバム', tabBarIcon: tabIcon('images-outline') }} />
        <Tabs.Screen
          name="talk"
          options={{
            title: 'トーク',
            tabBarIcon: tabIcon('chatbubbles-outline'),
            tabBarAccessibilityLabel: talkUnread > 0 ? `トーク、未読 ${talkUnread} 件` : 'トーク',
          }}
        />
      </Tabs>
    </TabBadgeContext.Provider>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, maxWidth: 240 },
  titleText: { fontSize: 17, lineHeight: 24, flexShrink: 1 },
  pressed: { opacity: 0.6 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  headerSide: { paddingHorizontal: Spacing.one },
});
