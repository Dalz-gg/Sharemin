import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { exitFade, FadeInView, PopIn, PressableScale } from '@/components/motion';
import { AppText, Button, EmptyState, ErrorText, Icon, Loading, Screen, SegmentedControl } from '@/components/ui';
import { Radius, softShadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { syncListReminders } from '@/lib/list-reminders';
import { readPreference, writePreference } from '@/lib/preferences';
import { useSpace } from '@/lib/space-context';
import {
  fetchSpaceWishRatings,
  fetchWishCommentCounts,
  fetchWishes,
  subscribeToWishes,
  summarizeWishRatings,
  useCoverUrls,
  WishCategories,
  WishCategoryOrder,
  type Wish,
  type WishCategory,
  type WishRatingSummary,
} from '@/lib/wishes';

import { Dropdown } from './dropdown';
import { WishCard } from './wish-card';

type Filter = 'all' | WishCategory;
type Status = 'open' | 'done';
/** 並び替え：期限順（既定）／優先度順（やりたい度の平均が高い順） */
type Sort = 'due' | 'priority';

function initialFilter(): Filter {
  const saved = readPreference('wishFilter');
  return saved && (saved === 'all' || saved in WishCategories) ? (saved as Filter) : 'all';
}

function initialSort(): Sort {
  return readPreference('wishSort') === 'priority' ? 'priority' : 'due';
}

/** これからのもの：期限が近い順 → いつか・期限なし（新しい順） */
function sortOpen(a: Wish, b: Wish) {
  if (a.due_date && b.due_date) return `${a.due_date}${a.due_time ?? ''}`.localeCompare(`${b.due_date}${b.due_time ?? ''}`);
  if (a.due_date) return -1;
  if (b.due_date) return 1;
  return b.created_at.localeCompare(a.created_at);
}

/** 優先度順：やりたい度の平均が高い順 → 評価人数が多い順 → 期限順。未評価は後ろ */
function sortByPriority(summaries: Record<string, WishRatingSummary>) {
  return (a: Wish, b: Wish) => {
    const sa = summaries[a.id];
    const sb = summaries[b.id];
    if (sa && sb) {
      if (sb.average !== sa.average) return sb.average - sa.average;
      if (sb.count !== sa.count) return sb.count - sa.count;
    } else if (sa) return -1;
    else if (sb) return 1;
    return sortOpen(a, b);
  };
}

/** やりたいことの一覧（スペースのみんなで共有） */
export function WishBoard() {
  const theme = useTheme();
  const { spaceId, memberName } = useSpace();
  const [wishes, setWishes] = useState<Wish[] | null>(null);
  const [ratingSummaries, setRatingSummaries] = useState<Record<string, WishRatingSummary>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [status, setStatus] = useState<Status>('open');
  const [sort, setSort] = useState<Sort>(initialSort);

  const load = useCallback(async () => {
    try {
      setError(null);
      setWishes(await fetchWishes(spaceId));
    } catch (e) {
      setError(toMessage(e));
      return;
    }
    // やりたい度とコメント数は、取れなくても一覧は見られるようにする
    // （データベースの更新 0014 がまだのときは、その案内を出す）
    try {
      const [ratings, counts] = await Promise.all([fetchSpaceWishRatings(spaceId), fetchWishCommentCounts(spaceId)]);
      setRatingSummaries(summarizeWishRatings(ratings));
      setCommentCounts(counts);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      load();
      syncListReminders();
    }, [load]),
  );

  // 友達が追加・変更したら、すぐ読み直す
  useEffect(() => subscribeToWishes(spaceId, load), [spaceId, load]);

  const inCategory = (wishes ?? []).filter((w) => filter === 'all' || w.category === filter);
  const open = inCategory.filter((w) => !w.done).sort(sort === 'priority' ? sortByPriority(ratingSummaries) : sortOpen);
  const done = inCategory
    .filter((w) => w.done)
    .sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''));
  const shown = status === 'open' ? open : done;
  const urls = useCoverUrls(shown.map((w) => w.cover_path));

  function changeFilter(next: Filter) {
    setFilter(next);
    writePreference('wishFilter', next);
  }

  function changeSort(next: Sort) {
    setSort(next);
    writePreference('wishSort', next);
  }

  const openForm = () =>
    router.push({
      pathname: '/space/[spaceId]/wish-form',
      params: { spaceId, category: filter === 'all' ? undefined : filter },
    });

  const openCount = (category: Filter) =>
    (wishes ?? []).filter((w) => !w.done && (category === 'all' || w.category === category)).length;

  if (!wishes && !error) return <Loading />;

  const label = filter === 'all' ? 'やりたいこと' : WishCategories[filter].label;
  const pad = (n: number) => String(n).padStart(2, '0');

  // 右下の追加ボタン（丸い朱のボタン。浮いているので、やわらかい影だけ付ける）
  const addButton = (
    <PopIn style={styles.fabWrap}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="やりたいことを追加"
        onPress={openForm}
        scaleTo={0.92}
        style={[styles.fab, { backgroundColor: theme.primary }, softShadow(theme.shadow, 2)]}>
        <Icon name="add" size={28} color="onPrimary" />
      </PressableScale>
    </PopIn>
  );

  return (
    <Screen footer={addButton}>
      {/* 見出し：件数と大きな題 */}
      <View style={styles.header}>
        <AppText variant="meta" color="textSecondary">
          LIST — {pad(open.length + done.length)} ITEMS ・ {pad(done.length)} DONE
        </AppText>
        <AppText variant="display">{label}</AppText>
      </View>

      <SegmentedControl<Status>
        value={status}
        onChange={setStatus}
        options={[
          { value: 'open', label: `これから ${open.length}` },
          { value: 'done', label: `済んだ ${done.length}` },
        ]}
      />

      <View style={styles.toolbar}>
        <View style={styles.flex}>
          <Dropdown<Filter>
            title="種類で絞り込む"
            value={filter}
            onChange={changeFilter}
            options={[
              { value: 'all', label: 'すべての種類', icon: 'apps-outline', count: openCount('all') },
              ...WishCategoryOrder.map((category) => ({
                value: category,
                label: WishCategories[category].label,
                icon: WishCategories[category].icon,
                count: openCount(category),
              })),
            ]}
          />
        </View>
        <Dropdown<Sort>
          title="並び替え"
          value={sort}
          onChange={changeSort}
          options={[
            { value: 'due', label: '期限順', icon: 'calendar-outline' },
            { value: 'priority', label: '優先度順', icon: 'star-outline' },
          ]}
        />
      </View>
      <ErrorText message={error} />

      {shown.length === 0 ? (
        status === 'open' ? (
          <EmptyState
            icon={filter === 'all' ? 'sparkles-outline' : WishCategories[filter].icon}
            title={`${label}を書き出そう`}
            message="行きたい場所、食べたいもの、観たい映画…。みんなで共有して、いつか一緒に叶えましょう。"
            action={<Button title="やりたいことを追加" icon="add" onPress={openForm} />}
          />
        ) : (
          <EmptyState
            icon="checkmark-done-outline"
            title="まだ済んだものはありません"
            message="叶えたやりたいことは、ここに思い出として残ります。"
          />
        )
      ) : (
        <View style={styles.cards}>
          {shown.map((wish, index) => (
            <Animated.View key={wish.id} exiting={exitFade} layout={LinearTransition.duration(220)}>
              <FadeInView index={index}>
                <WishCard
                  wish={wish}
                  number={index + 1}
                  creatorName={memberName(wish.created_by)}
                  ratingSummary={ratingSummaries[wish.id]}
                  commentCount={commentCounts[wish.id] ?? 0}
                  coverUrl={wish.cover_path ? urls[wish.cover_path] : undefined}
                  onPress={() =>
                    router.push({ pathname: '/space/[spaceId]/wish/[wishId]', params: { spaceId, wishId: wish.id } })
                  }
                />
              </FadeInView>
            </Animated.View>
          ))}
        </View>
      )}
      {/* 追加ボタンに隠れないように */}
      <View style={styles.fabSpace} />
    </Screen>
  );
}

const FAB_SIZE = 56;

const styles = StyleSheet.create({
  header: { gap: Spacing.one, paddingTop: Spacing.two },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1, flexDirection: 'row' },
  cards: { gap: Spacing.three - 2 },
  fabSpace: { height: FAB_SIZE + Spacing.three },
  fabWrap: { position: 'absolute', right: Spacing.three + 2, bottom: Spacing.three + 2 },
  fab: { borderRadius: Radius.round, width: FAB_SIZE, height: FAB_SIZE, alignItems: 'center', justifyContent: 'center' },
});
