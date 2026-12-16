import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberAvatar } from '@/components/member-avatar';
import { AppText, EmptyState, ErrorText, Icon, Loading } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import {
  deleteMessage,
  fetchConversation,
  fetchMessages,
  fetchReadStates,
  formatDayLabel,
  formatTime,
  isDifferentDay,
  markConversationRead,
  MESSAGE_MAX_LENGTH,
  MESSAGE_PAGE_SIZE,
  sendMessage,
  subscribeToConversation,
  upsertMessage,
  type Conversation,
  type Message,
  type ReadState,
} from '@/lib/talk';

/** 画面に並べる 1 行（新しい順。リストを上下逆にして、下から積み上げる） */
type Row = {
  message: Message;
  /** この上に日付の区切りを出すか */
  showDay: boolean;
  /** 送った人の名前とアイコンを出すか（グループトークで、続けて送ったときは省く） */
  showSender: boolean;
};

export default function ChatScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const { space, members, memberName } = useSpace();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [readStates, setReadStates] = useState<ReadState[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const markTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markRead = useCallback(() => {
    // 続けて届いたときに何度も送らないよう、少しまとめてから既読にする
    if (markTimer.current) clearTimeout(markTimer.current);
    markTimer.current = setTimeout(() => {
      markConversationRead(conversationId).catch(() => {});
    }, 300);
  }, [conversationId]);

  useEffect(
    () => () => {
      if (markTimer.current) clearTimeout(markTimer.current);
    },
    [],
  );

  const loadReadStates = useCallback(async () => {
    try {
      setReadStates(await fetchReadStates(conversationId));
    } catch {
      // 既読が読めなくても、トークはそのまま使える
    }
  }, [conversationId]);

  const load = useCallback(async () => {
    try {
      const [loadedConversation, loadedMessages] = await Promise.all([
        fetchConversation(conversationId),
        fetchMessages(conversationId),
      ]);
      setConversation(loadedConversation);
      setMessages((current) => {
        // すでに読み込んである昔の分は残す
        const older = current.filter(
          (m) => loadedMessages.length > 0 && m.created_at < loadedMessages[0].created_at,
        );
        return [...older, ...loadedMessages];
      });
      setHasMore((current) => current || loadedMessages.length === MESSAGE_PAGE_SIZE);
      if (loadedConversation) {
        await markConversationRead(conversationId);
        await loadReadStates();
      }
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setLoading(false);
    }
  }, [conversationId, loadReadStates]);

  // 開いたとき（ほかの画面から戻ったときも）に読み込み、既読にする
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 新しいメッセージ・取り消し・既読を、すぐ画面に反映する
  useEffect(
    () =>
      subscribeToConversation(conversationId, {
        onMessage: (message) => {
          setMessages((current) => upsertMessage(current, message));
          if (message.sender_id !== userId && !message.deleted_at) markRead();
        },
        onRead: loadReadStates,
      }),
    [conversationId, userId, markRead, loadReadStates],
  );

  async function loadOlder() {
    if (!hasMore || loadingOlder || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const older = await fetchMessages(conversationId, messages[0].created_at);
      setMessages((current) => older.reduce(upsertMessage, current));
      setHasMore(older.length === MESSAGE_PAGE_SIZE);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const sent = await sendMessage(conversationId, body, userId);
      setMessages((current) => upsertMessage(current, sent));
      setDraft('');
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function remove(message: Message) {
    const ok = await confirm(
      'メッセージを取り消す',
      '相手の画面からも消え、「取り消しました」と表示されます。',
      '取り消す',
    );
    if (!ok) return;
    try {
      await deleteMessage(message.id);
      setMessages((current) =>
        upsertMessage(current, { ...message, body: '', deleted_at: new Date().toISOString() }),
      );
    } catch (e) {
      setError(toMessage(e));
    }
  }

  const isGroup = conversation?.kind === 'space';
  const otherUserId = isGroup ? null : (readStates.find((r) => r.user_id !== userId)?.user_id ?? null);
  const memberIds = useMemo(() => new Set(members.map((m) => m.user_id)), [members]);
  // DM の相手がスペースを抜けたら、読めるけれど送れない
  const canPost = isGroup || (otherUserId !== null && memberIds.has(otherUserId));

  const rows = useMemo<Row[]>(() => {
    const result: Row[] = [];
    messages.forEach((message, index) => {
      const prev = messages[index - 1];
      const showDay = !prev || isDifferentDay(prev.created_at, message.created_at);
      const showSender = isGroup && message.sender_id !== userId && (showDay || prev.sender_id !== message.sender_id);
      result.push({ message, showDay, showSender });
    });
    return result.reverse();
  }, [messages, isGroup, userId]);

  /** そのメッセージを読んだ人の数（自分以外・今のメンバーだけ） */
  const readCount = useCallback(
    (message: Message) =>
      readStates.filter(
        (r) =>
          r.user_id !== message.sender_id &&
          memberIds.has(r.user_id) &&
          r.last_read_at !== null &&
          r.last_read_at >= message.created_at,
      ).length,
    [readStates, memberIds],
  );

  if (loading) return <Loading />;

  if (!conversation) {
    return (
      <EmptyState
        icon="chatbubbles-outline"
        title="トークが見つかりません"
        message="相手がスペースから抜けたか、トークを見る権限がありません。"
      />
    );
  }

  const title = isGroup ? (space?.name ?? 'トーク') : memberName(otherUserId);

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      <Stack.Screen options={{ title: isGroup ? `${title}（${members.length}）` : title }} />

      <FlatList
        inverted
        data={rows}
        keyExtractor={(row) => row.message.id}
        style={styles.flex}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        onEndReached={loadOlder}
        onEndReachedThreshold={0.3}
        ListFooterComponent={
          loadingOlder ? <ActivityIndicator color={theme.primary} style={styles.older} /> : undefined
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <AppText color="textSecondary" style={styles.center}>
              {isGroup
                ? 'スペースのみんなとのトークです。最初のメッセージを送ってみましょう。'
                : `${title}さんとの 2 人だけのトークです。`}
            </AppText>
          </View>
        }
        renderItem={({ item }) => (
          <MessageRow
            row={item}
            mine={item.message.sender_id === userId}
            isGroup={isGroup}
            readCount={readCount(item.message)}
            onLongPress={() => remove(item.message)}
          />
        )}
      />

      <ErrorText message={error} />

      {/* 入力欄 */}
      <View
        style={[
          styles.composer,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.two) + Spacing.one,
          },
        ]}>
        {canPost ? (
          <View style={styles.composerInner}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="メッセージを入力"
              placeholderTextColor={theme.textTertiary}
              multiline
              // Web では 1 行の高さから始める（スマホでは入力に合わせて自動で伸びる）
              rows={Platform.OS === 'web' ? 1 : undefined}
              maxLength={MESSAGE_MAX_LENGTH}
              accessibilityLabel="メッセージ"
              style={[
                styles.composerInput,
                Typography.body,
                { color: theme.text, backgroundColor: theme.surfaceMuted },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="送信"
              onPress={send}
              disabled={!draft.trim() || sending}
              style={[
                styles.sendButton,
                { backgroundColor: theme.primary, opacity: !draft.trim() || sending ? 0.4 : 1 },
              ]}>
              <Icon name="arrow-up" size={20} color="onPrimary" />
            </Pressable>
          </View>
        ) : (
          <View style={styles.composerInner}>
            <Icon name="information-circle-outline" size={18} color="textTertiary" />
            <AppText variant="small" color="textSecondary" style={styles.flex}>
              相手がスペースにいないため、このトークには送れません。
            </AppText>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/** メッセージ 1 つ分（必要なら日付の区切りと送った人の名前つき） */
function MessageRow({
  row,
  mine,
  isGroup,
  readCount,
  onLongPress,
}: {
  row: Row;
  mine: boolean;
  isGroup: boolean;
  readCount: number;
  onLongPress: () => void;
}) {
  const theme = useTheme();
  const { memberName } = useSpace();
  const { message, showDay, showSender } = row;
  const deleted = message.deleted_at !== null;
  const name = memberName(message.sender_id);

  // 既読：DM は「既読」、グループは「既読 2」のように人数
  const readLabel = !mine || deleted || readCount === 0 ? '' : isGroup ? `既読 ${readCount}` : '既読';

  const meta = (
    <View style={[styles.meta, mine ? styles.metaMine : null]}>
      {readLabel !== '' && (
        <AppText variant="small" color="primary" style={styles.metaText}>
          {readLabel}
        </AppText>
      )}
      <AppText variant="small" color="textTertiary" style={styles.metaText}>
        {formatTime(message.created_at)}
      </AppText>
    </View>
  );

  const bubble = (
    <Pressable
      accessibilityRole={mine && !deleted ? 'button' : undefined}
      accessibilityHint={mine && !deleted ? '長押しで取り消し' : undefined}
      onLongPress={mine && !deleted ? onLongPress : undefined}
      delayLongPress={400}
      style={[
        styles.bubble,
        deleted
          ? [styles.bubbleDeleted, { borderColor: theme.border }]
          : mine
            ? [styles.bubbleMine, { backgroundColor: theme.primary }]
            : [styles.bubbleOther, { backgroundColor: theme.surface, borderColor: theme.border }],
      ]}>
      {deleted ? (
        <View style={styles.deletedRow}>
          <Icon name="remove-circle-outline" size={14} color="textTertiary" />
          <AppText variant="small" color="textTertiary">
            {mine ? 'メッセージを取り消しました' : `${name}さんがメッセージを取り消しました`}
          </AppText>
        </View>
      ) : (
        <AppText color={mine ? 'onPrimary' : 'text'} selectable>
          {message.body}
        </AppText>
      )}
    </Pressable>
  );

  return (
    <View style={styles.rowWrap}>
      {showDay && (
        <View style={styles.dayWrap}>
          <View style={[styles.day, { backgroundColor: theme.surfaceMuted }]}>
            <AppText variant="small" color="textSecondary">
              {formatDayLabel(message.created_at)}
            </AppText>
          </View>
        </View>
      )}
      {mine ? (
        <View style={[styles.line, styles.lineMine]}>
          {meta}
          {bubble}
        </View>
      ) : (
        <View style={styles.line}>
          {isGroup && (
            <View style={styles.avatarSlot}>
              {showSender && <MemberAvatar userId={message.sender_id} name={name} size={32} />}
            </View>
          )}
          <View style={styles.otherColumn}>
            {showSender && (
              <AppText variant="small" color="textSecondary" numberOfLines={1} style={styles.sender}>
                {name}
              </AppText>
            )}
            <View style={styles.line}>
              {bubble}
              {meta}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  listContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  older: { paddingVertical: Spacing.three },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  rowWrap: { paddingVertical: 3 },
  dayWrap: { alignItems: 'center', paddingVertical: Spacing.two },
  day: { paddingHorizontal: Spacing.three, paddingVertical: 2, borderRadius: Radius.pill },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.one + 2 },
  lineMine: { justifyContent: 'flex-end' },
  avatarSlot: { width: 32, alignSelf: 'flex-start' },
  otherColumn: { flex: 1, gap: 2 },
  sender: { marginLeft: Spacing.one },
  bubble: {
    maxWidth: '80%',
    flexShrink: 1,
    paddingHorizontal: Spacing.three - 2,
    paddingVertical: Spacing.two,
    borderRadius: Radius.large + 2,
  },
  bubbleMine: { borderBottomRightRadius: Radius.small - 4 },
  bubbleOther: { borderWidth: 1, borderBottomLeftRadius: Radius.small - 4 },
  bubbleDeleted: { borderWidth: 1, borderStyle: 'dashed' },
  deletedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  meta: { alignItems: 'flex-start', paddingBottom: 2 },
  metaMine: { alignItems: 'flex-end' },
  metaText: { fontSize: 10, lineHeight: 14 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, paddingHorizontal: Spacing.three },
  composerInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  composerInput: {
    flex: 1,
    outlineStyle: 'solid',
    outlineWidth: 0,
    minHeight: 44,
    maxHeight: 140,
    borderRadius: Radius.large + 6,
    paddingHorizontal: Spacing.three,
    paddingTop: 10,
    paddingBottom: 10,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
