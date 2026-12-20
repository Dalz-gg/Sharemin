import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeInView } from '@/components/motion';
import { AppText, Button, Card, ErrorText, Icon, SectionTitle, SpaceBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { readLastSpaceId } from '@/lib/last-space';
import { fetchMySpaces, SpaceKindOrder, SpaceKinds, type Space } from '@/lib/spaces';

/** スペースを切り替える（自分が入っているスペースを 2人用・グループに分けて並べる） */
export function openSpace(spaceId: string) {
  // 設定などを閉じてから、そのスペースに入れ替える
  if (router.canDismiss()) router.dismissAll();
  router.replace({ pathname: '/space/[spaceId]', params: { spaceId } });
}

/** 設定の中の「スペース」のまとまり（切り替え・作る・参加） */
export function SpaceSwitcher() {
  return <SpaceSwitchList currentId={readLastSpaceId()} showActions />;
}

/**
 * スペースの切り替えリスト（2人用・グループに分けて並べる）。
 * showActions のときだけ「作る・コードで参加」も出す（スペースの外の設定用）。
 * スペースの中の左上からは、切り替えだけの画面として使う。
 */
export function SpaceSwitchList({
  currentId,
  showActions = false,
}: {
  currentId: string | null;
  showActions?: boolean;
}) {
  const theme = useTheme();
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchMySpaces()
        .then(setSpaces)
        .catch((e) => setError(toMessage(e)));
    }, []),
  );

  return (
    <Card style={styles.card}>
      <SectionTitle icon="swap-horizontal-outline" title="スペース" />
      <ErrorText message={error} />
      {spaces?.length === 0 && (
        <AppText color="textSecondary">
          {showActions
            ? 'まだスペースがありません。スペースを作って友達を招待するか、招待コードで参加しましょう。'
            : 'ほかに参加しているスペースはありません。'}
        </AppText>
      )}
      {SpaceKindOrder.map((kind) => {
        const group = (spaces ?? []).filter((space) => (space.kind ?? 'group') === kind);
        if (!group.length) return null;
        return (
          <View key={kind} style={styles.section}>
            <View style={styles.sectionHead}>
              <Icon name={SpaceKinds[kind].icon} size={14} color="textTertiary" />
              <AppText variant="small" color="textTertiary">
                {SpaceKinds[kind].section}
              </AppText>
            </View>
            {group.map((space, i) => {
              const current = space.id === currentId;
              return (
                <FadeInView key={space.id} index={i}>
                  <Card
                    onPress={() => openSpace(space.id)}
                    style={[styles.row, current && { borderColor: theme.primary, backgroundColor: theme.primarySoft }]}>
                    <SpaceBadge icon={space.icon} color={space.color} photoPath={space.icon_path} size={38} />
                    <AppText variant="heading" style={styles.flex} numberOfLines={1}>
                      {space.name}
                    </AppText>
                    {current ? (
                      <AppText variant="small" color="primary">
                        表示中
                      </AppText>
                    ) : (
                      <Icon name="chevron-forward" size={18} color="textTertiary" />
                    )}
                  </Card>
                </FadeInView>
              );
            })}
          </View>
        );
      })}
      {showActions && (
      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button title="作る" icon="add" compact onPress={() => router.push('/new-space')} />
        </View>
        <View style={styles.flex}>
          <Button
            title="コードで参加"
            icon="enter-outline"
            variant="secondary"
            compact
            onPress={() => router.push('/join')}
          />
        </View>
      </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  section: { gap: Spacing.two },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    boxShadow: 'none',
  },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: Spacing.two },
});
