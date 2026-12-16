import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState, ErrorText, SpaceBadge } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { fetchMySpaces, type Space } from '@/lib/spaces';

/** スペース一覧（ログイン後に最初に出る画面） */
export default function SpaceListScreen() {
  const theme = useTheme();
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setSpaces(await fetchMySpaces());
    } catch (e) {
      setError(toMessage(e));
    }
  }, []);

  // この画面に戻ってくるたびに読み直す
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityLabel="プロフィール"
              onPress={() => router.push('/profile')}
              hitSlop={12}>
              <Ionicons name="person-circle-outline" size={28} color={theme.text} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <View style={styles.inner}>
          <AppText variant="heading">スペース</AppText>
          <ErrorText message={error} />

          {spaces?.length === 0 && (
            <EmptyState
              emoji="🫶"
              title="まだスペースがありません"
              message="スペースを作って友達を招待するか、もらった招待コードで参加しましょう。"
            />
          )}

          {spaces?.map((space) => (
            <Card
              key={space.id}
              onPress={() =>
                router.push({ pathname: '/space/[spaceId]', params: { spaceId: space.id } })
              }>
              <View style={styles.row}>
                <SpaceBadge icon={space.icon} color={space.color} />
                <AppText variant="heading" style={styles.flex} numberOfLines={1}>
                  {space.name}
                </AppText>
                <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
              </View>
            </Card>
          ))}

          <View style={styles.actions}>
            <Button title="＋ スペースを作る" onPress={() => router.push('/new-space')} />
            <Button
              title="招待コードで参加"
              variant="secondary"
              onPress={() => router.push('/join')}
            />
          </View>
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
  actions: { gap: Spacing.two, marginTop: Spacing.two },
});
