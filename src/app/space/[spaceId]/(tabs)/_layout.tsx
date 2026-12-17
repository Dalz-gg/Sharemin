import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { StyleSheet, View, type ColorValue } from 'react-native';

import { AppText, IconButton, SpaceBadge, type IconName } from '@/components/ui';
import { FontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSpace } from '@/lib/space-context';
import { useTalkUnreadCount } from '@/lib/talk';

function tabIcon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size - 2} />;
  }
  return TabIcon;
}

/** スペースの中の 5 つのタブ */
export default function SpaceTabsLayout() {
  const theme = useTheme();
  const { space, spaceId } = useSpace();
  // トークの未読の数（タブに赤い数字で出す）
  const talkUnread = useTalkUnreadCount(spaceId);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textTertiary,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border },
        tabBarLabelStyle: { fontFamily: FontFamily.bold, fontSize: 10, lineHeight: 14 },
        headerStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: theme.background },
        headerTitleAlign: 'left',
        headerTitle: () => (
          <View style={styles.title}>
            {space && <SpaceBadge icon={space.icon} color={space.color} size={30} />}
            <AppText variant="heading" numberOfLines={1}>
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
          tabBarIcon: tabIcon('chatbubbles-outline'),
          tabBarBadge: talkUnread > 0 ? (talkUnread > 99 ? '99+' : talkUnread) : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.danger, color: theme.surface, fontFamily: FontFamily.bold },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, maxWidth: 260 },
  headerSide: { paddingHorizontal: Spacing.one },
});
