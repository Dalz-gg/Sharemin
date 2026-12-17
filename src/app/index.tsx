import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { FadeInView } from '@/components/motion';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Icon,
  IconButton,
  PaperBackground,
  SpaceBadge,
} from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { fetchMySpaces, SpaceKindOrder, SpaceKinds, type Space } from '@/lib/spaces';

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
            <IconButton name="settings-outline" label="設定" onPress={() => router.push('/profile')} />
          ),
        }}
      />
      <View style={[styles.flex, { backgroundColor: theme.background }]}>
        <PaperBackground />
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} />
          }>
          <View style={styles.inner}>
            <AppText variant="display">スペース</AppText>
            <ErrorText message={error} />

            {spaces?.length === 0 && (
              <EmptyState
                icon="people-outline"
                title="まだスペースがありません"
                message="スペースを作って友達を招待するか、もらった招待コードで参加しましょう。"
              />
            )}

            {/* 2人用とグループ用で分けて並べる */}
            {SpaceKindOrder.map((kind, sectionIndex) => {
              const group = (spaces ?? []).filter((space) => (space.kind ?? 'group') === kind);
              if (!group.length) return null;
              return (
                <View key={kind} style={styles.section}>
                  <View style={styles.sectionHead}>
                    <Icon name={SpaceKinds[kind].icon} size={16} color="textSecondary" />
                    <AppText variant="label" color="textSecondary">
                      {SpaceKinds[kind].section}
                    </AppText>
                    <AppText variant="small" color="textTertiary">
                      {group.length}
                    </AppText>
                  </View>
                  <View style={styles.list}>
                    {group.map((space, i) => (
                      <FadeInView key={space.id} index={sectionIndex * 3 + i}>
                        <Card
                          onPress={() =>
                            router.push({ pathname: '/space/[spaceId]', params: { spaceId: space.id } })
                          }>
                          <View style={styles.row}>
                            <SpaceBadge icon={space.icon} color={space.color} />
                            <AppText variant="heading" style={styles.flex} numberOfLines={1}>
                              {space.name}
                            </AppText>
                            <Icon name="chevron-forward" size={18} color="textTertiary" />
                          </View>
                        </Card>
                      </FadeInView>
                    ))}
                  </View>
                </View>
              );
            })}

            <View style={styles.actions}>
              <Button title="スペースを作る" icon="add" onPress={() => router.push('/new-space')} />
              <Button
                title="招待コードで参加"
                icon="enter-outline"
                variant="secondary"
                onPress={() => router.push('/join')}
              />
            </View>
          </View>
        </ScrollView>
      </View>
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
  section: { gap: Spacing.two },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingHorizontal: Spacing.one },
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
  actions: { gap: Spacing.two, marginTop: Spacing.two },
});
