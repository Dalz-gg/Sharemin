import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Icon,
  IconBadge,
  Screen,
  SegmentedControl,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import {
  fetchLists,
  ListKindOrder,
  ListKinds,
  subscribeToSpaceLists,
  type ListKind,
  type ListWithCounts,
} from '@/lib/lists';
import { readPreference, writePreference } from '@/lib/preferences';
import { useSpace } from '@/lib/space-context';

function initialKind(): ListKind {
  const saved = readPreference('listKind');
  return saved === 'todo' || saved === 'want' ? saved : 'wish';
}

/** リストのタブ：やりたいこと・TODO・欲しいもの を切り替えて、リストの一覧を出す */
export default function ListsTab() {
  const { spaceId } = useSpace();
  const [kind, setKind] = useState<ListKind>(initialKind);
  const [lists, setLists] = useState<ListWithCounts[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setLists(await fetchLists(spaceId, kind));
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId, kind]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 友達がリストや項目を変えたら、すぐ読み直す
  useEffect(() => subscribeToSpaceLists(spaceId, load), [spaceId, load]);

  function changeKind(next: ListKind) {
    if (next === kind) return;
    setLists(null);
    setKind(next);
    writePreference('listKind', next);
  }

  const openForm = () =>
    router.push({ pathname: '/space/[spaceId]/list-form', params: { spaceId, kind } });

  const info = ListKinds[kind];

  return (
    <Screen>
      <SegmentedControl<ListKind>
        value={kind}
        onChange={changeKind}
        options={ListKindOrder.map((value) => ({
          value,
          label: ListKinds[value].label,
          icon: ListKinds[value].icon,
        }))}
      />
      <ErrorText message={error} />

      {lists?.length === 0 ? (
        <EmptyState
          icon={info.icon}
          title={`${info.label}のリストを作ろう`}
          message={info.empty}
          action={<Button title="リストを作る" icon="add" onPress={openForm} />}
        />
      ) : (
        <>
          <View style={styles.lists}>
            {lists?.map((list) => (
              <ListCard key={list.id} list={list} spaceId={spaceId} />
            ))}
          </View>
          {lists && <Button title="新しいリスト" icon="add" variant="secondary" onPress={openForm} />}
        </>
      )}
    </Screen>
  );
}

function ListCard({ list, spaceId }: { list: ListWithCounts; spaceId: string }) {
  const theme = useTheme();
  const ratio = list.total === 0 ? 0 : list.done / list.total;
  return (
    <Card
      onPress={() =>
        router.push({ pathname: '/space/[spaceId]/list/[listId]', params: { spaceId, listId: list.id } })
      }>
      <View style={styles.row}>
        <IconBadge name={ListKinds[list.kind].icon} size={40} />
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <AppText variant="heading" numberOfLines={1} style={styles.flexShrink}>
              {list.title}
            </AppText>
            {list.visibility === 'private' && <Icon name="lock-closed-outline" size={14} color="textTertiary" />}
          </View>
          <View style={styles.progressRow}>
            <View style={[styles.track, { backgroundColor: theme.surfaceMuted }]}>
              <View style={[styles.bar, { width: `${ratio * 100}%`, backgroundColor: theme.primary }]} />
            </View>
            <AppText variant="small" color="textSecondary">
              {list.done} / {list.total}
            </AppText>
          </View>
        </View>
        <Icon name="chevron-forward" size={18} color="textTertiary" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  lists: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1, gap: Spacing.one + 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  flexShrink: { flexShrink: 1 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  track: { flex: 1, height: 6, borderRadius: Radius.pill, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: Radius.pill },
});
