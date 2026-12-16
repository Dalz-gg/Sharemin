import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { DueEditor, type Due } from '@/components/lists/due-editor';
import { MemberAvatar } from '@/components/member-avatar';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Icon,
  IconButton,
  Loading,
  Screen,
  SectionTitle,
  SegmentedControl,
  TextField,
} from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { syncListReminders } from '@/lib/list-reminders';
import { formatDateTime, formatDue, isOverdue, reminderLabel } from '@/lib/lists';
import { requestReminderPermission } from '@/lib/reminders';
import { useSpace } from '@/lib/space-context';
import {
  addComment,
  deleteComment,
  deleteTodo,
  fetchComments,
  fetchReactions,
  fetchTodo,
  Priorities,
  Reactions,
  setReaction,
  subscribeToTodos,
  updateTodo,
  type Priority,
  type ReactionKind,
  type Todo,
  type TodoComment,
  type TodoReaction,
} from '@/lib/todos';

/** TODO の詳細：自分のものは編集でき、みんなでコメント・リアクションできる */
export default function TodoScreen() {
  const { todoId } = useLocalSearchParams<{ todoId: string }>();
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, memberName } = useSpace();

  const [todo, setTodo] = useState<Todo | null>(null);
  const [reactions, setReactions] = useState<TodoReaction[]>([]);
  const [comments, setComments] = useState<TodoComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'save' | 'delete' | 'done' | 'comment' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 入力中の値（自分の TODO のとき）
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [priority, setPriority] = useState<Priority>(2);
  const [due, setDue] = useState<Due>({ date: null, time: null, someday: false, remindBefore: null });
  const [isPrivate, setIsPrivate] = useState(false);
  const [draft, setDraft] = useState('');

  const loadActivity = useCallback(async () => {
    try {
      const [loadedReactions, loadedComments] = await Promise.all([fetchReactions(todoId), fetchComments(todoId)]);
      setReactions(loadedReactions);
      setComments(loadedComments);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [todoId]);

  useEffect(() => {
    fetchTodo(todoId)
      .then(async (loaded) => {
        await loadActivity();
        if (!loaded) return;
        setTodo(loaded);
        setTitle(loaded.title);
        setNote(loaded.note);
        setPriority(loaded.priority);
        setDue({
          date: loaded.due_date,
          time: loaded.due_time?.slice(0, 5) ?? null,
          someday: false,
          remindBefore: loaded.remind_before,
        });
        setIsPrivate(loaded.is_private);
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [todoId, loadActivity]);

  // コメント・リアクションをすぐ反映する（入力中の値は変えない）
  useEffect(
    () =>
      subscribeToTodos(spaceId, () => {
        loadActivity();
        fetchTodo(todoId)
          .then((loaded) => setTodo((current) => (loaded && current ? { ...current, done: loaded.done, done_at: loaded.done_at } : loaded)))
          .catch(() => undefined);
      }),
    [spaceId, todoId, loadActivity],
  );

  const mine = todo?.owner_id === userId;

  async function save() {
    if (!todo) return;
    setError(null);
    if (!title.trim()) return setError('タイトルを入力してください。');
    setBusy('save');
    try {
      if (due.remindBefore !== null && Platform.OS !== 'web') {
        const granted = await requestReminderPermission();
        if (!granted) notify('通知が許可されていません', '設定アプリで、このアプリの通知を許可してください。');
      }
      await updateTodo(todo.id, {
        title: title.trim(),
        note: note.trim(),
        priority,
        due_date: due.date,
        due_time: due.date ? due.time : null,
        remind_before: due.date ? due.remindBefore : null,
        is_private: isPrivate,
      });
      syncListReminders();
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function toggleDone() {
    if (!todo) return;
    setBusy('done');
    setError(null);
    try {
      await updateTodo(todo.id, { done: !todo.done });
      setTodo({ ...todo, done: !todo.done, done_at: todo.done ? null : new Date().toISOString() });
      syncListReminders();
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!todo) return;
    if (!(await confirm('TODO を削除', `「${todo.title}」を削除しますか？`, '削除する'))) return;
    setBusy('delete');
    try {
      await deleteTodo(todo.id);
      syncListReminders();
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function react(kind: ReactionKind) {
    const on = !reactions.some((r) => r.kind === kind && r.user_id === userId);
    setReactions((current) =>
      on
        ? [...current, { todo_id: todoId, user_id: userId, kind, created_at: new Date().toISOString() }]
        : current.filter((r) => !(r.kind === kind && r.user_id === userId)),
    );
    try {
      await setReaction(todoId, userId, kind, on);
    } catch (e) {
      setError(toMessage(e));
      loadActivity();
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || busy === 'comment') return;
    setBusy('comment');
    setError(null);
    try {
      await addComment(todoId, body);
      setDraft('');
      await loadActivity();
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function removeComment(comment: TodoComment) {
    if (!(await confirm('コメントを削除', 'このコメントを削除しますか？', '削除する'))) return;
    try {
      await deleteComment(comment.id);
      setComments((current) => current.filter((c) => c.id !== comment.id));
    } catch (e) {
      setError(toMessage(e));
    }
  }

  if (loading) return <Loading />;
  if (!todo) {
    return <EmptyState icon="search-outline" title="TODO が見つかりません" message="削除されたか、非公開になった可能性があります。" />;
  }

  const ownerName = mine ? '自分' : memberName(todo.owner_id);
  const overdue = !todo.done && isOverdue(todo.due_date, todo.due_time);

  return (
    <Screen>
      <Stack.Screen options={{ title: `${ownerName}の TODO` }} />

      {/* 完了の切り替え（持ち主だけ） */}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: todo.done, disabled: !mine }}
        onPress={toggleDone}
        disabled={!mine || busy === 'done'}
        style={[
          styles.doneToggle,
          {
            backgroundColor: todo.done ? theme.primarySoft : theme.surface,
            borderColor: todo.done ? theme.primary : theme.border,
          },
        ]}>
        <Icon
          name={todo.done ? 'checkmark-circle' : 'ellipse-outline'}
          size={24}
          color={todo.done ? 'primary' : 'textTertiary'}
        />
        <View style={styles.flex}>
          <AppText variant="heading" color={todo.done ? 'primary' : 'textSecondary'}>
            {todo.done ? '完了' : '未完了'}
          </AppText>
          {todo.done && todo.done_at && (
            <AppText variant="small" color="textSecondary">
              {formatDateTime(todo.done_at)} に完了
            </AppText>
          )}
        </View>
        {mine && (
          <AppText variant="small" color="textTertiary">
            押して切り替え
          </AppText>
        )}
      </Pressable>

      {mine ? (
        <>
          <TextField label="タイトル" value={title} onChangeText={setTitle} maxLength={100} />
          <View style={styles.field}>
            <AppText variant="label" color="textSecondary">
              優先度
            </AppText>
            <SegmentedControl<'1' | '2' | '3'>
              value={String(priority) as '1' | '2' | '3'}
              onChange={(v) => setPriority(Number(v) as Priority)}
              options={([1, 2, 3] as Priority[]).map((p) => ({
                value: String(p) as '1' | '2' | '3',
                label: Priorities[p].label,
                icon: Priorities[p].icon,
              }))}
            />
          </View>
          <DueEditor value={due} onChange={setDue} remindHint="自分のスマホにだけ通知が届きます。" />
          <TextField label="メモ" value={note} onChangeText={setNote} multiline maxLength={1000} />
          <View style={styles.field}>
            <AppText variant="label" color="textSecondary">
              公開範囲
            </AppText>
            <SegmentedControl<'space' | 'private'>
              value={isPrivate ? 'private' : 'space'}
              onChange={(v) => setIsPrivate(v === 'private')}
              options={[
                { value: 'space', label: 'メンバー全員', icon: 'people-outline' },
                { value: 'private', label: '自分だけ', icon: 'lock-closed-outline' },
              ]}
            />
          </View>
          <ErrorText message={error} />
          <Button title="保存する" onPress={save} loading={busy === 'save'} />
          <Button title="削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
        </>
      ) : (
        <Card style={styles.summary}>
          <View style={styles.owner}>
            <MemberAvatar userId={todo.owner_id} name={memberName(todo.owner_id) || '?'} size={24} />
            <AppText variant="small" color="textSecondary">
              {memberName(todo.owner_id)}の TODO
            </AppText>
          </View>
          <AppText variant="title" style={todo.done && styles.doneText}>
            {todo.title}
          </AppText>
          <View style={styles.facts}>
            <Fact
              icon={Priorities[todo.priority].icon}
              text={`優先度 ${Priorities[todo.priority].label}`}
              warn={todo.priority === 1}
            />
            {todo.due_date && (
              <Fact icon="calendar-outline" text={`期限 ${formatDue(todo.due_date, todo.due_time)}`} warn={overdue} />
            )}
            {todo.due_date && todo.remind_before !== null && (
              <Fact icon="notifications-outline" text={reminderLabel(todo.remind_before, Boolean(todo.due_time))} />
            )}
          </View>
          {todo.note !== '' && <AppText color="textSecondary">{todo.note}</AppText>}
        </Card>
      )}

      {/* リアクション */}
      <View style={styles.field}>
        <SectionTitle icon="happy-outline" title="リアクション" />
        <View style={styles.reactions}>
          {Reactions.map((r) => {
            const who = reactions.filter((x) => x.kind === r.kind);
            const selected = who.some((x) => x.user_id === userId);
            return (
              <Pressable
                key={r.kind}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${r.label} ${who.length}`}
                onPress={() => react(r.kind)}
                style={[
                  styles.reaction,
                  {
                    backgroundColor: selected ? theme.primarySoft : theme.surface,
                    borderColor: selected ? theme.primary : theme.border,
                  },
                ]}>
                <Icon name={r.icon} size={16} color={selected ? 'primary' : 'textSecondary'} />
                <AppText variant="small" color={selected ? 'primary' : 'textSecondary'}>
                  {r.label}
                  {who.length > 0 ? ` ${who.length}` : ''}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {reactions.length > 0 && (
          <AppText variant="small" color="textTertiary">
            {[...new Set(reactions.map((r) => memberName(r.user_id)))].join('、')} がリアクションしました
          </AppText>
        )}
      </View>

      {/* コメント */}
      <View style={styles.field}>
        <SectionTitle icon="chatbubbles-outline" title={`コメント ${comments.length}`} />
        {comments.map((comment) => {
          const canDelete = comment.user_id === userId || mine;
          return (
            <View key={comment.id} style={styles.comment}>
              <MemberAvatar userId={comment.user_id} name={memberName(comment.user_id) || '?'} size={30} />
              <View style={[styles.bubble, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.commentHead}>
                  <AppText variant="label" style={styles.flex} numberOfLines={1}>
                    {memberName(comment.user_id)}
                  </AppText>
                  <AppText variant="small" color="textTertiary">
                    {formatDateTime(comment.created_at)}
                  </AppText>
                  {canDelete && (
                    <IconButton
                      name="trash-outline"
                      label="コメントを削除"
                      size={14}
                      color="textTertiary"
                      onPress={() => removeComment(comment)}
                    />
                  )}
                </View>
                <AppText>{comment.body}</AppText>
              </View>
            </View>
          );
        })}
        <View style={[styles.composer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={mine ? 'コメントを書く…' : `${ownerName}さんに応援コメント…`}
            placeholderTextColor={theme.textTertiary}
            multiline
            maxLength={500}
            style={[styles.composerInput, Typography.body, { color: theme.text }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="送信"
            onPress={send}
            disabled={!draft.trim() || busy === 'comment'}
            style={[
              styles.send,
              { backgroundColor: theme.primary, opacity: !draft.trim() || busy === 'comment' ? 0.4 : 1 },
            ]}>
            <Icon name="arrow-up" size={18} color="onPrimary" />
          </Pressable>
        </View>
        {!mine && <ErrorText message={error} />}
      </View>
    </Screen>
  );
}

function Fact({ icon, text, warn }: { icon: Parameters<typeof Icon>[0]['name']; text: string; warn?: boolean }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={14} color={warn ? 'danger' : 'primary'} />
      <AppText variant="small" color={warn ? 'danger' : 'textSecondary'}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: Spacing.two },
  doneToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
  },
  summary: { gap: Spacing.two },
  owner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  doneText: { textDecorationLine: 'line-through' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.one },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.three - 4,
    height: 34,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  comment: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  bubble: { flex: 1, borderWidth: 1, borderRadius: Radius.medium, paddingHorizontal: Spacing.three - 4, paddingVertical: Spacing.two, gap: 2 },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 22 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.large,
    paddingLeft: Spacing.three - 4,
    paddingRight: 6,
    paddingVertical: 6,
  },
  composerInput: { flex: 1, minHeight: 38, maxHeight: 120, paddingTop: 8, outlineStyle: 'solid', outlineWidth: 0 },
  send: { width: 38, height: 38, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
