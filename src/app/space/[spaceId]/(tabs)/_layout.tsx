import { Ionicons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, SpaceBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSpace } from '@/lib/space-context';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  }
  return TabIcon;
}

/** スペースの中の 5 つのタブ */
export default function SpaceTabsLayout() {
  const theme = useTheme();
  const { space, spaceId } = useSpace();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        headerTitle: () => (
          <View style={styles.title}>
            {space && <SpaceBadge icon={space.icon} color={space.color} size={28} />}
            <AppText variant="heading" numberOfLines={1}>
              {space?.name}
            </AppText>
          </View>
        ),
        headerLeft: () => (
          <Pressable
            accessibilityLabel="スペース一覧に戻る"
            onPress={() => router.dismissTo('/')}
            hitSlop={12}
            style={styles.headerButton}>
            <Ionicons name="chevron-back" size={24} color={theme.text} />
          </Pressable>
        ),
        headerRight: () => (
          <Pressable
            accessibilityLabel="スペース設定"
            onPress={() =>
              router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } })
            }
            hitSlop={12}
            style={styles.headerButton}>
            <Ionicons name="settings-outline" size={22} color={theme.text} />
          </Pressable>
        ),
      }}>
      <Tabs.Screen name="index" options={{ title: 'ホーム', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="lists" options={{ title: 'リスト', tabBarIcon: tabIcon('checkbox-outline') }} />
      <Tabs.Screen
        name="calendar"
        options={{ title: 'カレンダー', tabBarIcon: tabIcon('calendar-outline') }}
      />
      <Tabs.Screen name="notes" options={{ title: 'ノート', tabBarIcon: tabIcon('book-outline') }} />
      <Tabs.Screen
        name="talk"
        options={{ title: 'トーク', tabBarIcon: tabIcon('chatbubbles-outline') }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, maxWidth: 240 },
  headerButton: { paddingHorizontal: Spacing.three },
});
