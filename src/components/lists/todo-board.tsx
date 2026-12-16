import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { MemberAvatar } from '@/components/member-avatar';
import { AppText, EmptyState, ErrorText, Icon, IconButton, Loading, type IconName } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { toMessage } from '@/lib/errors';
import { syncListReminders } from '@/lib/list-reminders';
import { formatDue, isOverdue } from '@/lib/lists';
import { readPreference, writePreference } from '@/lib/preferences';
import { useSpace } from '@/lib/space-context';
import {
  addTodo,
  fetchTodoActivity,
  fetchTodos,
  Priorities,
  Reactions,
  reorderTodos,
  sortTodos,
  subscribeToTodos,
  TodoSorts,
  updateTodo,
  type Priority,
  type Todo,
  type TodoReaction,
  type TodoSort,
} from '@/lib/todos';

import { Dropdown } from './dropdown';
import { justSwiped, SwipeToComplete } from './swipe-row';

function initialSort(): TodoSort {
  const saved = readPreference('todoSort');
  return saved === 'priority' || saved === 'due' ? saved : 'manual';
}

/** TODO の一覧（メンバーを選んで、その人の TODO を見る） */
export function TodoBoard() {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, members } = useSpace();
  const [todos, setTodos] = useState<Todo[] | null>(null);
  const [reactions, setReactions] = useState<TodoReaction[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [ownerId, setOwnerId] = useState(userId);
  const [sort, setSort] = useState<TodoSort>(initialSort);
  const [reordering, setReordering] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftPriority, setDraftPriority] = useState<Priority>(2);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [loaded, activity] = await Promise.all([fetchTodos(spaceId), fetchTodoActivity(spaceId)]);
      setTodos(loaded);
      setReactions(activity.reactions);
      setCommentCounts(activity.commentCounts);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 友達の TODO・コメント・リアクションを、すぐ反映する
  useEffect(() => subscribeToTodos(spaceId, load), [spaceId, load]);

  const isMine = ownerId === userId;
  const theirs = (todos ?? []).filter((t) => t.owner_id === ownerId);
  const open = sortTodos(
    theirs.filter((t) => !t.done),
    sort,
  );
  const done = theirs.filter((t) => t.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''));
  const canReorder = isMine && sort === 'manual' && open.length > 1;

  // 自分を先頭に、メンバーを並べる
  const people = [
    ...members.filter((m) => m.user_id === userId),
    ...members.filter((m) => m.user_id !== userId),
  ];

  function changeSort(next: TodoSort) {
    setSort(next);
    setReordering(false);
    writePreference('todoSort', next);
  }

  async function add() {
    const title = draft.trim();
    if (!title || adding) return;
    setAdding(true);
    setError(null);
    try {
      const created = await addTodo(spaceId, title, draftPriority);
      setTodos((current) => [...(current ?? []).filter((t) => t.id !== created.id), created]);
      setDraft('');
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setAdding(false);
    }
  }

  async function toggle(todo: Todo) {
    // 先に画面を変えてから保存する（すばやく反応させるため）
    const doneNow = !todo.done;
    setTodos((current) =>
      (current ?? []).map((t) =>
        t.id === todo.id ? { ...t, done: doneNow, done_at: doneNow ? new Date().toISOString() : null } : t,
      ),
    );
    try {
      await updateTodo(todo.id, { done: doneNow });
      if (todo.remind_before !== null) syncListReminders();
    } catch (e) {
      setError(toMessage(e));
      load();
    }
  }

  async function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= open.length) return;
    const next = [...open];
    [next[index], next[target]] = [next[target], next[index]];
    const ids = [...next, ...done].map((t) => t.id);
    const position = new Map(ids.map((id, i) => [id, i + 1]));
    setTodos((current) => (current ?? []).map((t) => (position.has(t.id) ? { ...t, position: position.get(t.id)! } : t)));
    try {
      await reorderTodos(ids);
    } catch (e) {
      setError(toMessage(e));
      load();
    }
  }

  if (!todos && !error) return <Loading />;

  const ownerName = isMine
    ? '自分'
    : members.find((m) => m.user_id === ownerId)?.profile?.display_name || '名前なし';

  return (
    <View style={styles.wrap}>
      {/* メンバーを選ぶ */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.peopleScroll}
        contentContainerStyle={styles.people}>
        {people.map((member) => {
          const selected = member.user_id === ownerId;
          const name = member.user_id === userId ? '自分' : member.profile?.display_name || '名前なし';
          const count = (todos ?? []).filter((t) => t.owner_id === member.user_id && !t.done).length;
          return (
            <Pressable
              key={member.user_id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={`${name}の TODO（${count}件）`}
              onPress={() => {
                setOwnerId(member.user_id);
                setReordering(false);
              }}
              style={[
                styles.person,
                {
                  backgroundColor: selected ? theme.primarySoft : theme.surface,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}>
              <MemberAvatar userId={member.user_id} name={member.profile?.display_name || '?'} size={26} />
              <AppText variant="label" color={selected ? 'primary' : 'text'} numberOfLines={1} style={styles.personName}>
                {name}
              </AppText>
              <View style={[styles.count, { backgroundColor: selected ? theme.primary : theme.surfaceMuted }]}>
                <AppText variant="small" color={selected ? 'onPrimary' : 'textSecondary'}>
                  {count}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* 並べ方 */}
      <View style={styles.toolbar}>
        <View style={styles.flexRow}>
          <Dropdown<TodoSort>
            title="並べ方"
            value={sort}
            onChange={changeSort}
            options={TodoSorts.map((s) => ({ value: s.value, label: s.label, icon: s.icon }))}
          />
        </View>
        {canReorder && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: reordering }}
            onPress={() => setReordering((v) => !v)}
            style={[
              styles.reorderButton,
              {
                backgroundColor: reordering ? theme.primary : theme.surface,
                borderColor: reordering ? theme.primary : theme.border,
              },
            ]}>
            <Icon name={reordering ? 'checkmark' : 'swap-vertical-outline'} size={16} color={reordering ? 'onPrimary' : 'primary'} />
            <AppText variant="label" color={reordering ? 'onPrimary' : 'primary'}>
              {reordering ? '完了' : '並び替え'}
            </AppText>
          </Pressable>
        )}
      </View>

      {/* 自分の TODO をすばやく追加 */}
      {isMine && (
        <View style={[styles.composer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`優先度：${Priorities[draftPriority].label}（押すと切り替え）`}
            onPress={() => setDraftPriority((p) => ((p % 3) + 1) as Priority)}
            hitSlop={6}
            style={[styles.priorityToggle, { backgroundColor: theme.surfaceMuted }]}>
            <Icon name={Priorities[draftPriority].icon} size={14} color={Priorities[draftPriority].color} />
            <AppText variant="small" color={Priorities[draftPriority].color}>
              {Priorities[draftPriority].label}
            </AppText>
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="TODO を追加…"
            placeholderTextColor={theme.textTertiary}
            onSubmitEditing={add}
            submitBehavior="submit"
            returnKeyType="done"
            maxLength={100}
            style={[styles.composerInput, Typography.body, { color: theme.text }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="追加"
            onPress={add}
            disabled={!draft.trim() || adding}
            style={[styles.addButton, { backgroundColor: theme.primary, opacity: !draft.trim() || adding ? 0.4 : 1 }]}>
            <Icon name="arrow-up" size={18} color="onPrimary" />
          </Pressable>
        </View>
      )}

      <ErrorText message={error} />

      {open.length === 0 && done.length === 0 ? (
        <EmptyState
          icon="checkmark-done-outline"
          title={isMine ? 'TODO はまだありません' : `${ownerName}の TODO はまだありません`}
          message={
            isMine
              ? '上の欄から追加しましょう。右にスライドすると完了にできます。'
              : 'TODO が追加されると、ここで見て応援できます。'
          }
        />
      ) : (
        <>
          {open.length > 0 ? (
            <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {open.map((todo, index) => (
                <TodoRow
                  key={todo.id}
                  todo={todo}
                  first={index === 0}
                  mine={isMine}
                  reactions={reactions.filter((r) => r.todo_id === todo.id)}
                  comments={commentCounts[todo.id] ?? 0}
                  reordering={reordering}
                  canMoveUp={index > 0}
                  canMoveDown={index < open.length - 1}
                  onMove={(delta) => move(index, delta)}
                  onToggle={() => toggle(todo)}
                />
              ))}
            </View>
          ) : (
            <View style={[styles.allDone, { backgroundColor: theme.primarySoft }]}>
              <Icon name="checkmark-done-outline" size={18} color="primary" />
              <AppText color="primary">すべて完了しました</AppText>
            </View>
          )}

          {isMine && open.length > 0 && !reordering && (
            <AppText variant="small" color="textTertiary" style={styles.hint}>
              右にスライドすると完了にできます
            </AppText>
          )}

          {done.length > 0 && (
            <>
              <Pressable accessibilityRole="button" onPress={() => setShowDone((v) => !v)} style={styles.doneHeader}>
                <Icon name={showDone ? 'chevron-down' : 'chevron-forward'} size={16} color="textSecondary" />
                <AppText variant="label" color="textSecondary">
                  完了済み {done.length}件
                </AppText>
              </Pressable>
              {showDone && (
                <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  {done.map((todo, index) => (
                    <TodoRow
                      key={todo.id}
                      todo={todo}
                      first={index === 0}
                      mine={isMine}
                      reactions={reactions.filter((r) => r.todo_id === todo.id)}
                      comments={commentCounts[todo.id] ?? 0}
                      reordering={false}
                      onToggle={() => toggle(todo)}
                    />
                  ))}
                </View>
              )}
            </>
          )}
        </>
      )}
    </View>
  );
}

/** TODO の 1 行 */
function TodoRow({
  todo,
  first,
  mine,
  reactions,
  comments,
  reordering,
  canMoveUp,
  canMoveDown,
  onMove,
  onToggle,
}: {
  todo: Todo;
  first: boolean;
  mine: boolean;
  reactions: TodoReaction[];
  comments: number;
  reordering: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMove?: (delta: -1 | 1) => void;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const { spaceId } = useSpace();
  const priority = Priorities[todo.priority];
  const overdue = !todo.done && isOverdue(todo.due_date, todo.due_time);

  const meta: { key: string; icon: IconName; label: string; color?: 'danger' | 'primary' }[] = [];
  if (todo.priority !== 2 && !todo.done)
    meta.push({ key: 'p', icon: priority.icon, label: `優先度 ${priority.label}`, color: todo.priority === 1 ? 'danger' : undefined });
  if (todo.due_date)
    meta.push({ key: 'd', icon: 'calendar-outline', label: formatDue(todo.due_date, todo.due_time), color: overdue ? 'danger' : undefined });
  if (todo.remind_before !== null && !todo.done) meta.push({ key: 'r', icon: 'notifications-outline', label: '' });
  if (todo.is_private) meta.push({ key: 'l', icon: 'lock-closed-outline', label: '' });
  if (todo.note) meta.push({ key: 'n', icon: 'document-text-outline', label: '' });
  if (comments > 0) meta.push({ key: 'c', icon: 'chatbubble-outline', label: String(comments) });

  const kinds = Reactions.filter((r) => reactions.some((x) => x.kind === r.kind));

  const row = (
    <View
      style={[
        styles.row,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
      ]}>
      <View style={[styles.stripe, { backgroundColor: todo.done ? 'transparent' : theme[priority.color] }]} />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: todo.done, disabled: !mine }}
        accessibilityLabel={todo.title}
        onPress={() => !justSwiped() && onToggle()}
        disabled={!mine || reordering}
        hitSlop={10}
        style={[
          styles.check,
          {
            borderColor: todo.done ? theme.primary : theme.textTertiary,
            backgroundColor: todo.done ? theme.primary : 'transparent',
            opacity: mine ? 1 : 0.6,
          },
        ]}>
        {todo.done && <Icon name="checkmark" size={15} color="onPrimary" />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={reordering}
        style={styles.rowBody}
        onPress={() => {
          if (justSwiped()) return;
          router.push({ pathname: '/space/[spaceId]/todo/[todoId]', params: { spaceId, todoId: todo.id } });
        }}>
        <AppText color={todo.done ? 'textTertiary' : 'text'} style={todo.done && styles.doneText} numberOfLines={2}>
          {todo.title}
        </AppText>
        {(meta.length > 0 || kinds.length > 0) && (
          <View style={styles.meta}>
            {meta.map((m) => (
              <View key={m.key} style={styles.metaItem}>
                <Icon name={m.icon} size={12} color={m.color ?? 'textTertiary'} />
                {m.label !== '' && (
                  <AppText variant="small" color={m.color ?? 'textSecondary'} numberOfLines={1}>
                    {m.label}
                  </AppText>
                )}
              </View>
            ))}
            {kinds.length > 0 && (
              <View style={[styles.reactions, { backgroundColor: theme.primarySoft }]}>
                {kinds.slice(0, 3).map((k) => (
                  <Icon key={k.kind} name={k.icon} size={11} color="primary" />
                ))}
                <AppText variant="small" color="primary">
                  {reactions.length}
                </AppText>
              </View>
            )}
          </View>
        )}
      </Pressable>
      {reordering ? (
        <View style={styles.moveButtons}>
          <IconButton name="chevron-up" label="上へ" size={20} color={canMoveUp ? 'primary' : 'border'} onPress={() => canMoveUp && onMove?.(-1)} />
          <IconButton name="chevron-down" label="下へ" size={20} color={canMoveDown ? 'primary' : 'border'} onPress={() => canMoveDown && onMove?.(1)} />
        </View>
      ) : (
        <Icon name="chevron-forward" size={16} color="textTertiary" />
      )}
    </View>
  );

  return (
    <SwipeToComplete enabled={mine && !reordering} done={todo.done} onComplete={onToggle}>
      {row}
    </SwipeToComplete>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three, flexGrow: 1 },
  peopleScroll: { flexGrow: 0 },
  people: { gap: Spacing.two, paddingVertical: 2 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingLeft: 4,
    paddingRight: Spacing.two,
    height: 36,
    borderRadius: Radius.pill,
    borderWidth: 1,
    maxWidth: 200,
  },
  personName: { flexShrink: 1 },
  count: { minWidth: 22, height: 20, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flexRow: { flex: 1, flexDirection: 'row' },
  reorderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.large,
    paddingLeft: Spacing.two,
    paddingRight: 6,
    minHeight: 52,
  },
  priorityToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: Spacing.two,
    height: 28,
    borderRadius: Radius.pill,
  },
  composerInput: { flex: 1, minHeight: 44, outlineStyle: 'solid', outlineWidth: 0 },
  addButton: { width: 38, height: 38, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  group: { borderWidth: 1, borderRadius: Radius.large, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    paddingVertical: Spacing.three - 4,
    paddingRight: Spacing.three - 4,
    minHeight: 56,
  },
  stripe: { width: 3, alignSelf: 'stretch', borderRadius: 2, marginLeft: 3 },
  check: {
    width: 24,
    height: 24,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 3 },
  doneText: { textDecorationLine: 'line-through' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.three - 4, rowGap: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  reactions: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, borderRadius: Radius.pill },
  moveButtons: { flexDirection: 'row' },
  allDone: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.large },
  hint: { textAlign: 'center', marginTop: -Spacing.two },
  doneHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingVertical: Spacing.one },
});
