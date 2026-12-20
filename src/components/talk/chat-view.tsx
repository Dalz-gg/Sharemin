import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberAvatar } from '@/components/member-avatar';
import { Durations, enterFade, enterUp, exitFade, PopIn, PressableScale } from '@/components/motion';
import { MessageActions } from '@/components/talk/message-actions';
import { PhotoViewer } from '@/components/talk/photo-viewer';
import { AppText, EmptyState, ErrorText, Icon, Loading, SpaceBadge, type IconName } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import {
  applyReaction,
  deleteMessage,
  editMessage,
  fetchConversation,
  fetchMessages,
  fetchMessagesByIds,
  fetchReactions,
  fetchReadStates,
  formatDayLabel,
  formatTime,
  isDifferentDay,
  markConversationRead,
  MAX_PHOTOS_PER_SEND,
  MESSAGE_MAX_LENGTH,
  MESSAGE_PAGE_SIZE,
  messagePreview,
  reactionInfo,
  sendMessage,
  sendPhoto,
  setReaction,
  subscribeToConversation,
  upsertMessage,
  useChatPhotoUrls,
  type Conversation,
  type Message,
  type MessageReaction,
  type ReactionKind,
  type ReadState,
} from '@/lib/talk';

/** 画面に並べる 1 行（新しい順。リストを上下逆にして、下から積み上げる） */
type Row = {
  message: Message;
  /** この上に日付の区切りを出すか */
  showDay: boolean;
  /** 送った人の名前とアイコンを出すか（グループトークで、続けて送ったときは省く） */
  showSender: boolean;
  /** 同じ人が続けて送ったまとまりの、最初・最後か（吹き出しの角の詰め方と、既読・時刻の位置に使う） */
  groupStart: boolean;
  groupEnd: boolean;
};

/** 同じ人が同じ日に 3 分以内に続けて送ったものを、ひとまとまりに見せる */
const GROUP_GAP_MS = 3 * 60 * 1000;
function sameGroup(a: Message | undefined, b: Message | undefined): boolean {
  if (!a || !b || a.sender_id !== b.sender_id) return false;
  if (isDifferentDay(a.created_at, b.created_at)) return false;
  return Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) <= GROUP_GAP_MS;
}

/** 入力欄の「いま何をしているか」：ふつうに送る・返信する・編集する */
type ComposeMode = { kind: 'normal' } | { kind: 'reply'; message: Message } | { kind: 'edit'; message: Message };

/**
 * トークの画面（メッセージの一覧と入力欄）。
 * トーク画面（chat/[conversationId]）と、2人用スペースのトークのタブの両方で使う。
 * inTab：タブの中に置くとき（下のすき間はタブバーが取るので、入力欄では取らない）
 */
export function ChatView({ conversationId, inTab = false }: { conversationId: string; inTab?: boolean }) {
  const theme = useTheme();
  const type = useTypography();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const userId = useUserId();
  const { space, spaceId, members, memberName } = useSpace();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  // 返信先のうち、一覧にまだ読み込んでいないメッセージ
  const [extraMessages, setExtraMessages] = useState<Record<string, Message>>({});
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [readStates, setReadStates] = useState<ReadState[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<ComposeMode>({ kind: 'normal' });
  const [sending, setSending] = useState(false);
  const [photoProgress, setPhotoProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [menuMessage, setMenuMessage] = useState<Message | null>(null);
  const [viewer, setViewer] = useState<{ url: string; path: string } | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  // 開いているあいだに届いた・送った・取り消したメッセージ（これだけ動きを付ける。開いたときの分は動かさない）
  const [liveIds, setLiveIds] = useState<ReadonlySet<string>>(() => new Set());
  const markLive = useCallback((id: string) => {
    setLiveIds((current) => (current.has(id) ? current : new Set(current).add(id)));
  }, []);
  const markTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<FlatList<Row>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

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
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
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

  /** 読み込んだメッセージのリアクションを、最新のものに入れ替える */
  const loadReactions = useCallback(
    async (ids: string[]) => {
      if (!ids.length) return;
      try {
        const loaded = await fetchReactions(conversationId, ids);
        const idSet = new Set(ids);
        setReactions((current) => [...current.filter((r) => !idSet.has(r.message_id)), ...loaded]);
      } catch {
        // リアクションが読めなくても、トークはそのまま使える
      }
    },
    [conversationId],
  );

  const load = useCallback(async () => {
    try {
      const [loadedConversation, loadedMessages] = await Promise.all([
        fetchConversation(conversationId),
        fetchMessages(conversationId),
      ]);
      setConversation(loadedConversation);
      setMessages((current) => {
        // すでに読み込んである昔の分は残す
        const older = current.filter((m) => loadedMessages.length > 0 && m.created_at < loadedMessages[0].created_at);
        return [...older, ...loadedMessages];
      });
      setHasMore((current) => current || loadedMessages.length === MESSAGE_PAGE_SIZE);
      if (loadedConversation) {
        await Promise.all([
          loadReactions(loadedMessages.map((m) => m.id)),
          markConversationRead(conversationId).then(loadReadStates),
        ]);
      }
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setLoading(false);
    }
  }, [conversationId, loadReadStates, loadReactions]);

  // 開いたとき（ほかの画面から戻ったときも）に読み込み、既読にする
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 新しいメッセージ・編集・取り消し・既読・リアクションを、すぐ画面に反映する
  useEffect(
    () =>
      subscribeToConversation(conversationId, {
        onMessage: (message) => {
          markLive(message.id);
          setMessages((current) => upsertMessage(current, message));
          if (message.deleted_at) {
            setReactions((current) => current.filter((r) => r.message_id !== message.id));
          }
          if (message.sender_id !== userId && !message.deleted_at) markRead();
        },
        onRead: loadReadStates,
        onReaction: (messageId, reactorId, reaction) =>
          setReactions((current) => applyReaction(current, messageId, reactorId, reaction)),
      }),
    [conversationId, userId, markRead, loadReadStates, markLive],
  );

  const messagesById = useMemo(() => {
    const map: Record<string, Message> = { ...extraMessages };
    for (const m of messages) map[m.id] = m;
    return map;
  }, [messages, extraMessages]);

  // 返信先が一覧にまだ無いときは、そのメッセージだけ読み込む（引用を出すため）
  const missingReplyIds = useMemo(
    () =>
      [...new Set(messages.map((m) => m.reply_to_id).filter((id): id is string => !!id && !messagesById[id]))].join(
        ',',
      ),
    [messages, messagesById],
  );
  useEffect(() => {
    if (!missingReplyIds) return;
    let active = true;
    fetchMessagesByIds(missingReplyIds.split(','))
      .then((found) => {
        if (!active) return;
        setExtraMessages((current) => {
          const next = { ...current };
          for (const m of found) next[m.id] = m;
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [missingReplyIds]);

  async function loadOlder() {
    if (!hasMore || loadingOlder || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const older = await fetchMessages(conversationId, messages[0].created_at);
      setMessages((current) => older.reduce(upsertMessage, current));
      setHasMore(older.length === MESSAGE_PAGE_SIZE);
      await loadReactions(older.map((m) => m.id));
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setLoadingOlder(false);
    }
  }

  function resetComposer() {
    setMode({ kind: 'normal' });
    setDraft('');
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      if (mode.kind === 'edit') {
        if (body !== mode.message.body) {
          const edited = await editMessage(mode.message.id, body);
          setMessages((current) => upsertMessage(current, edited));
        }
      } else {
        const replyToId = mode.kind === 'reply' ? mode.message.id : null;
        const sent = await sendMessage(conversationId, body, userId, replyToId);
        markLive(sent.id);
        setMessages((current) => upsertMessage(current, sent));
      }
      resetComposer();
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function pickPhotos(source: 'library' | 'camera') {
    if (sending) return;
    setError(null);
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        notify('カメラを使えません', '設定アプリで、このアプリのカメラの使用を許可してください。');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 1,
      });
    } else {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_PHOTOS_PER_SEND,
        orderedSelection: true,
        quality: 1,
      });
    }
    if (result.canceled || !result.assets?.length) return;

    let assets = result.assets.filter((a) => a.type !== 'video');
    if (assets.length > MAX_PHOTOS_PER_SEND) {
      notify(
        '写真が多すぎます',
        `1 回に送れるのは ${MAX_PHOTOS_PER_SEND} 枚までです。最初の ${MAX_PHOTOS_PER_SEND} 枚を送ります。`,
      );
      assets = assets.slice(0, MAX_PHOTOS_PER_SEND);
    }

    // 返信中なら、1 枚目をその返信にする
    let replyToId = mode.kind === 'reply' ? mode.message.id : null;
    setSending(true);
    setPhotoProgress({ done: 0, total: assets.length });
    let failed = 0;
    let firstError: unknown = null;
    for (const [index, asset] of assets.entries()) {
      try {
        const sent = await sendPhoto(spaceId, conversationId, asset.uri, userId, replyToId);
        markLive(sent.id);
        replyToId = null;
        setMessages((current) => upsertMessage(current, sent));
      } catch (e) {
        failed += 1;
        firstError ??= e;
      }
      setPhotoProgress({ done: index + 1, total: assets.length });
    }
    setPhotoProgress(null);
    setSending(false);
    if (mode.kind === 'reply' && failed < assets.length) setMode({ kind: 'normal' });
    if (failed) setError(`${failed}枚の写真を送れませんでした。${toMessage(firstError)}`);
  }

  async function remove(message: Message) {
    const ok = await confirm(
      '送信を取り消す',
      '相手の画面からも消え、「メッセージを取り消しました」と表示されます。',
      '取り消す',
    );
    if (!ok) return;
    try {
      await deleteMessage(message);
      markLive(message.id);
      setMessages((current) =>
        upsertMessage(current, {
          ...message,
          body: '',
          image_path: null,
          image_width: null,
          image_height: null,
          deleted_at: new Date().toISOString(),
        }),
      );
      setReactions((current) => current.filter((r) => r.message_id !== message.id));
      if (mode.kind !== 'normal' && mode.message.id === message.id) resetComposer();
    } catch (e) {
      setError(toMessage(e));
    }
  }

  async function react(message: Message, reaction: ReactionKind | null) {
    const before = reactions;
    // 先に画面に出してから保存する（失敗したら元に戻す）
    setReactions((current) => applyReaction(current, message.id, userId, reaction));
    try {
      await setReaction(message.id, userId, reaction);
    } catch (e) {
      setReactions(before);
      setError(toMessage(e));
    }
  }

  /** 返信の引用を押したら、元のメッセージまで動いて少しのあいだ目立たせる */
  function jumpTo(messageId: string) {
    // 一覧は新しい順（messages の逆）に並んでいる
    const position = messages.findIndex((m) => m.id === messageId);
    if (position < 0) return;
    const index = messages.length - 1 - position;
    listRef.current?.scrollToIndex({
      index,
      viewPosition: 0.5,
      animated: true,
    });
    setHighlightId(messageId);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightId(null), 1600);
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
      const next = messages[index + 1];
      const showDay = !prev || isDifferentDay(prev.created_at, message.created_at);
      const groupStart = !sameGroup(prev, message);
      const groupEnd = !sameGroup(message, next);
      const showSender = isGroup && message.sender_id !== userId && groupStart;
      result.push({ message, showDay, showSender, groupStart, groupEnd });
    });
    return result.reverse();
  }, [messages, isGroup, userId]);

  const reactionsByMessage = useMemo(() => {
    const map: Record<string, MessageReaction[]> = {};
    for (const r of reactions) (map[r.message_id] ??= []).push(r);
    return map;
  }, [reactions]);

  const photoUrls = useChatPhotoUrls(messages.map((m) => m.image_path));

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

  const title = isGroup ? (space?.name ?? 'トーク') : memberName(otherUserId);

  // ヘッダーに、相手のアイコンと名前（グループならスペースのアイコンと名前・人数）を出す
  useLayoutEffect(() => {
    if (!conversation) return;
    navigation.setOptions({
      // タブの中では title を変えない（タブの名前が「トーク」から変わってしまうため）
      ...(inTab ? {} : { title }),
      headerTitle: () => (
        <View style={styles.headerTitle}>
          {isGroup ? (
            space && <SpaceBadge icon={space.icon} color={space.color} photoPath={space.icon_path} size={30} />
          ) : (
            <MemberAvatar userId={otherUserId} name={title} size={30} />
          )}
          <AppText variant="heading" numberOfLines={1} style={styles.flexShrink}>
            {isGroup ? `${title}（${members.length}）` : title}
          </AppText>
        </View>
      ),
    });
  }, [navigation, inTab, conversation, isGroup, title, space, otherUserId, members.length]);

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

  const menuMine = menuMessage?.sender_id === userId;
  const myMenuReaction = menuMessage
    ? (reactions.find((r) => r.message_id === menuMessage.id && r.user_id === userId)?.reaction ?? null)
    : null;
  const canSend = !!draft.trim() && !sending;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      {/* 方眼の点を打った紙 */}
      <FlatList
        ref={listRef}
        inverted
        data={rows}
        keyExtractor={(row) => row.message.id}
        style={styles.flex}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        onEndReached={loadOlder}
        onEndReachedThreshold={0.3}
        onScrollToIndexFailed={(info) => {
          // まだ描いていない行のときは、だいたいの位置まで動いてからもう一度ねらう
          listRef.current?.scrollToOffset({
            offset: info.averageItemLength * info.index,
            animated: true,
          });
          setTimeout(
            () =>
              listRef.current?.scrollToIndex({
                index: info.index,
                viewPosition: 0.5,
                animated: true,
              }),
            300,
          );
        }}
        ListFooterComponent={
          loadingOlder ? <ActivityIndicator color={theme.primary} style={styles.older} /> : undefined
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            {!isGroup && <MemberAvatar userId={otherUserId} name={title} size={72} />}
            <AppText variant="heading" style={styles.center}>
              {isGroup ? 'スペースのみんなとのトークです' : `${title}さんとの 2 人だけのトークです`}
            </AppText>
            <AppText color="textSecondary" style={styles.center}>
              最初のメッセージを送ってみましょう。写真も送れます。
            </AppText>
          </View>
        }
        renderItem={({ item }) => (
          <MessageRow
            row={item}
            mine={item.message.sender_id === userId}
            isGroup={isGroup}
            readCount={readCount(item.message)}
            replyTo={item.message.reply_to_id ? (messagesById[item.message.reply_to_id] ?? null) : null}
            reactions={reactionsByMessage[item.message.id] ?? []}
            photoUrl={item.message.image_path ? photoUrls[item.message.image_path] : undefined}
            highlighted={highlightId === item.message.id}
            live={liveIds.has(item.message.id)}
            onOpenMenu={() => setMenuMessage(item.message)}
            onOpenPhoto={(url, path) => setViewer({ url, path })}
            onJump={jumpTo}
            onReact={(reaction) => react(item.message, reaction)}
            canReact={canPost}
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
            paddingBottom: (inTab ? Spacing.two : Math.max(insets.bottom, Spacing.two)) + Spacing.one,
          },
        ]}>
        {canPost ? (
          <View style={styles.composerColumn}>
            {mode.kind !== 'normal' && (
              <ComposeBanner
                icon={mode.kind === 'reply' ? 'arrow-undo-outline' : 'create-outline'}
                title={
                  mode.kind === 'reply'
                    ? `${mode.message.sender_id === userId ? '自分' : memberName(mode.message.sender_id)}への返信`
                    : 'メッセージを編集'
                }
                preview={messagePreview(mode.message)}
                onClose={resetComposer}
              />
            )}
            {photoProgress && (
              <View style={styles.progress}>
                <ActivityIndicator color={theme.primary} size="small" />
                <AppText variant="small" color="textSecondary">
                  写真を送っています（{photoProgress.done}/{photoProgress.total}）
                </AppText>
              </View>
            )}
            <View style={styles.composerInner}>
              {mode.kind !== 'edit' && (
                <>
                  <ComposerIcon
                    icon="image-outline"
                    label="写真を送る"
                    disabled={sending}
                    onPress={() => pickPhotos('library')}
                  />
                  {Platform.OS !== 'web' && (
                    <ComposerIcon
                      icon="camera-outline"
                      label="写真を撮って送る"
                      disabled={sending}
                      onPress={() => pickPhotos('camera')}
                    />
                  )}
                </>
              )}
              <TextInput
                ref={inputRef}
                value={draft}
                onChangeText={setDraft}
                placeholder={mode.kind === 'edit' ? '新しいメッセージ' : 'メッセージを入力'}
                placeholderTextColor={theme.textTertiary}
                multiline
                // Web では 1 行の高さから始める（スマホでは入力に合わせて自動で伸びる）
                rows={Platform.OS === 'web' ? 1 : undefined}
                maxLength={MESSAGE_MAX_LENGTH}
                accessibilityLabel="メッセージ"
                style={[
                  styles.composerInput,
                  type.body,
                  { color: theme.text, backgroundColor: theme.background, borderColor: theme.border },
                ]}
              />
              {/* 押せないときは薄くする（押したときの動きと重ならないよう、外側で薄くする） */}
              <View style={!canSend && styles.sendDisabled}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={mode.kind === 'edit' ? '編集を保存' : '送信'}
                  onPress={send}
                  disabled={!canSend}
                  scaleTo={0.9}
                  style={[styles.sendButton, { backgroundColor: theme.primary }]}>
                  <Icon name={mode.kind === 'edit' ? 'checkmark' : 'arrow-up'} size={20} color="onPrimary" />
                </PressableScale>
              </View>
            </View>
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

      <MessageActions
        message={menuMessage}
        mine={menuMine}
        canPost={canPost}
        myReaction={myMenuReaction}
        onClose={() => setMenuMessage(null)}
        onReact={(reaction) => {
          if (menuMessage) react(menuMessage, reaction);
          setMenuMessage(null);
        }}
        onReply={() => {
          if (menuMessage) setMode({ kind: 'reply', message: menuMessage });
          setMenuMessage(null);
          setTimeout(() => inputRef.current?.focus(), 250);
        }}
        onEdit={() => {
          if (menuMessage) {
            setMode({ kind: 'edit', message: menuMessage });
            setDraft(menuMessage.body);
          }
          setMenuMessage(null);
          setTimeout(() => inputRef.current?.focus(), 250);
        }}
        onDelete={() => {
          const target = menuMessage;
          setMenuMessage(null);
          if (target) remove(target);
        }}
      />

      <PhotoViewer url={viewer?.url ?? null} path={viewer?.path ?? null} onClose={() => setViewer(null)} />
    </KeyboardAvoidingView>
  );
}

/** 入力欄の上に出す「◯◯への返信」「メッセージを編集」の帯 */
function ComposeBanner({
  icon,
  title,
  preview,
  onClose,
}: {
  icon: IconName;
  title: string;
  preview: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <Animated.View
      entering={enterFade()}
      exiting={exitFade}
      style={[styles.banner, { backgroundColor: theme.background, borderColor: theme.border }]}>
      <Icon name={icon} size={16} color="primary" />
      <View style={styles.flex}>
        <AppText variant="label" color="primary" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="small" color="textSecondary" numberOfLines={1}>
          {preview}
        </AppText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="やめる" onPress={onClose} hitSlop={10}>
        <Icon name="close" size={18} color="textSecondary" />
      </Pressable>
    </Animated.View>
  );
}

function ComposerIcon({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    // 押せないときは薄くする（押したときの動きと重ならないよう、外側で薄くする）
    <View style={disabled && styles.composerIconDisabled}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={disabled}
        hitSlop={6}
        scaleTo={0.88}
        style={styles.composerIcon}>
        <Icon name={icon} size={24} color="primary" />
      </PressableScale>
    </View>
  );
}

/** メッセージ 1 つ分（必要なら日付の区切りと送った人の名前つき） */
function MessageRow({
  row,
  mine,
  isGroup,
  readCount,
  replyTo,
  reactions,
  photoUrl,
  highlighted,
  live,
  canReact,
  onOpenMenu,
  onOpenPhoto,
  onJump,
  onReact,
}: {
  row: Row;
  mine: boolean;
  isGroup: boolean;
  readCount: number;
  replyTo: Message | null;
  reactions: MessageReaction[];
  photoUrl: string | undefined;
  highlighted: boolean;
  /** 開いているあいだに届いた・送った・取り消したメッセージか（動きを付ける） */
  live: boolean;
  canReact: boolean;
  onOpenMenu: () => void;
  onOpenPhoto: (url: string, path: string) => void;
  onJump: (messageId: string) => void;
  onReact: (reaction: ReactionKind | null) => void;
}) {
  const theme = useTheme();
  const userId = useUserId();
  const { memberName } = useSpace();
  const { width: windowWidth } = useWindowDimensions();
  const { message, showDay, showSender, groupStart, groupEnd } = row;
  const deleted = message.deleted_at !== null;
  const name = memberName(message.sender_id);
  const hasPhoto = !deleted && !!message.image_path;
  const hasText = !deleted && !!message.body;

  // 既読：DM は「既読」、グループは「既読 2」のように人数
  const readLabel = !mine || deleted || readCount === 0 ? '' : isGroup ? `既読 ${readCount}` : '既読';

  // 既読・時刻は、続けて送ったまとまりの最後の吹き出しの横にだけ出す（既読は最後のものが読まれていれば前も読まれている）
  const edited = !deleted && !!message.edited_at;
  const meta = (groupEnd || edited) && (
    <View style={[styles.meta, mine ? styles.metaMine : null]}>
      {groupEnd && readLabel !== '' && (
        <AppText variant="label" color="primary" style={styles.metaJa}>
          {readLabel}
        </AppText>
      )}
      {edited && (
        <AppText variant="small" color="textTertiary" style={styles.metaJa}>
          編集済み
        </AppText>
      )}
      {/* 時刻は等幅の英数字（meta） */}
      {groupEnd && (
        <AppText variant="meta" color="textTertiary">
          {formatTime(message.created_at)}
        </AppText>
      )}
    </View>
  );

  // 長押し（Web ではクリック）でメニューを開く
  const menuProps = deleted
    ? {}
    : {
        onLongPress: onOpenMenu,
        onPress: Platform.OS === 'web' ? onOpenMenu : undefined,
        delayLongPress: 350,
        accessibilityRole: 'button' as const,
        accessibilityHint: '長押しで返信・リアクション・編集・取り消し',
      };

  const quote = replyTo && !deleted && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="返信先のメッセージへ移動"
      onPress={() => onJump(replyTo.id)}
      style={[
        styles.quote,
        mine && !hasPhoto
          ? { borderColor: theme.onPrimary, backgroundColor: `${theme.onPrimary}1A` }
          : { borderColor: theme.border, backgroundColor: theme.background },
      ]}>
      <AppText
        variant="label"
        color={mine && !hasPhoto ? 'onPrimary' : 'primary'}
        numberOfLines={1}
        style={styles.quoteText}>
        {replyTo.sender_id === userId ? '自分' : memberName(replyTo.sender_id)}
      </AppText>
      <View style={styles.quoteLine}>
        {replyTo.image_path && !replyTo.deleted_at && (
          <Icon name="image-outline" size={12} color={mine && !hasPhoto ? 'onPrimary' : 'textSecondary'} />
        )}
        <AppText
          variant="small"
          color={mine && !hasPhoto ? 'onPrimary' : 'textSecondary'}
          numberOfLines={1}
          style={[styles.quoteText, styles.flexShrink]}>
          {messagePreview(replyTo)}
        </AppText>
      </View>
    </Pressable>
  );

  // 続けて送ったときは、話し手側の「となりの吹き出しとつながる角」だけ小さくする（1 つだけなら全部丸い）
  const corners = mine
    ? {
        borderTopRightRadius: groupStart ? Radius.bubble : Radius.small,
        borderBottomRightRadius: groupEnd ? Radius.bubble : Radius.small,
      }
    : {
        borderTopLeftRadius: groupStart ? Radius.bubble : Radius.small,
        borderBottomLeftRadius: groupEnd ? Radius.bubble : Radius.small,
      };

  // 吹き出しは角の丸い形：自分はテーマの色に白い文字、相手は紙の色に細い枠。話し手側の下の角だけ少し詰める
  const bubbleStyle = [
    styles.bubble,
    mine
      ? { backgroundColor: theme.primary, borderColor: theme.primary }
      : { backgroundColor: theme.surface, borderColor: theme.border },
    corners,
  ];

  let content;
  if (deleted) {
    content = (
      <View style={[styles.bubble, styles.bubbleDeleted, { borderColor: theme.border }, corners]}>
        <View style={styles.deletedRow}>
          <Icon name="remove-circle-outline" size={14} color="textTertiary" />
          <AppText variant="small" color="textTertiary">
            {mine ? 'メッセージを取り消しました' : `${name}さんがメッセージを取り消しました`}
          </AppText>
        </View>
      </View>
    );
  } else if (hasPhoto) {
    // 横に「既読・時刻」を並べるすき間を残す（狭い画面では写真を小さくする）
    const width = Math.round(Math.min(220, Math.min(windowWidth, MaxContentWidth) * 0.55));
    const ratio = message.image_width && message.image_height ? message.image_height / message.image_width : 0.75;
    const height = Math.round(Math.min(320, Math.max(120, width * ratio)));
    content = (
      <View style={[styles.photoColumn, mine && styles.alignEnd]}>
        {quote}
        <Pressable
          {...menuProps}
          onPress={() => photoUrl && onOpenPhoto(photoUrl, message.image_path!)}
          accessibilityRole="imagebutton"
          accessibilityLabel={`${mine ? '自分' : name}が送った写真`}
          style={[styles.photo, { width, height, backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
          {photoUrl ? (
            <Image
              source={{
                uri: photoUrl,
                cacheKey: message.image_path ?? undefined,
              }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <ActivityIndicator color={theme.primary} />
          )}
        </Pressable>
        {hasText && (
          <View style={bubbleStyle}>
            <AppText color={mine ? 'onPrimary' : 'text'}>{message.body}</AppText>
          </View>
        )}
      </View>
    );
  } else {
    content = (
      <Pressable {...menuProps} style={bubbleStyle}>
        {quote}
        <AppText color={mine ? 'onPrimary' : 'text'}>{message.body}</AppText>
      </Pressable>
    );
  }

  // 送信を取り消したときは、吹き出しがふわっと消えて「取り消しました」に入れ替わる
  content = (
    <Animated.View
      key={deleted ? 'deleted' : 'message'}
      entering={deleted && live ? enterFade(Durations.fast) : undefined}
      exiting={deleted ? undefined : exitFade}
      style={hasPhoto ? styles.contentPhoto : styles.contentWrap}>
      {content}
    </Animated.View>
  );

  const reactionBar = !deleted && reactions.length > 0 && (
    <ReactionBar reactions={reactions} mine={mine} canReact={canReact} onReact={onReact} />
  );

  return (
    <Animated.View
      // 新しく届いた・送ったメッセージは、下からふわっと出る
      entering={live && !deleted ? enterUp() : undefined}
      style={[
        styles.rowWrap,
        // 返信の引用から飛んできたメッセージは、蛍光ペンの色で少しのあいだ目立たせる
        { paddingTop: groupStart ? Spacing.two : 1, paddingBottom: groupEnd ? Spacing.one : 1 },
        highlighted && { backgroundColor: theme.primarySoft },
      ]}>
      {showDay && (
        // 日付の区切り：真ん中に小さな丸い札
        <View style={styles.dayWrap}>
          <View style={[styles.day, { backgroundColor: theme.surfaceMuted }]}>
            <AppText variant="small" color="textSecondary">
              {formatDayLabel(message.created_at)}
            </AppText>
          </View>
        </View>
      )}
      {mine ? (
        <View style={styles.alignEnd}>
          <View style={[styles.line, styles.lineMine]}>
            {meta}
            {content}
          </View>
          {reactionBar}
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
              {content}
              {meta}
            </View>
            {reactionBar}
          </View>
        </View>
      )}
    </Animated.View>
  );
}

/** メッセージの下に出すリアクション（種類ごとの数）。押すと自分のリアクションを付け外しする */
function ReactionBar({
  reactions,
  mine,
  canReact,
  onReact,
}: {
  reactions: MessageReaction[];
  mine: boolean;
  canReact: boolean;
  onReact: (reaction: ReactionKind | null) => void;
}) {
  const theme = useTheme();
  const userId = useUserId();
  const { memberName } = useSpace();
  const myReaction = reactions.find((r) => r.user_id === userId)?.reaction ?? null;

  const groups: { kind: ReactionKind; users: string[] }[] = [];
  for (const r of reactions) {
    const group = groups.find((g) => g.kind === r.reaction);
    if (group) group.users.push(r.user_id);
    else groups.push({ kind: r.reaction, users: [r.user_id] });
  }

  return (
    <View style={[styles.reactionBar, mine && styles.reactionBarMine]}>
      {groups.map((g) => {
        const info = reactionInfo(g.kind);
        const selected = myReaction === g.kind;
        const who = g.users.map((id) => (id === userId ? '自分' : memberName(id))).join('、');
        return (
          <PopIn key={g.kind}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${info.label}：${who}`}
              accessibilityState={{ selected }}
              disabled={!canReact}
              onPress={() => onReact(selected ? null : g.kind)}
              // 丸いつぶ。自分が付けたものはテーマの色
              style={[
                styles.reactionPill,
                {
                  backgroundColor: selected ? theme.primarySoft : theme.surface,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}>
              <Icon name={info.icon} size={14} color={selected ? 'text' : 'textSecondary'} />
              {g.users.length > 1 && (
                <AppText variant="meta" color={selected ? 'text' : 'textSecondary'}>
                  {g.users.length}
                </AppText>
              )}
            </PressableScale>
          </PopIn>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  alignEnd: { alignItems: 'flex-end' },
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    maxWidth: 260,
  },
  listContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  older: { paddingVertical: Spacing.three },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
  },
  rowWrap: { paddingHorizontal: Spacing.one, borderRadius: Radius.medium },
  dayWrap: { alignItems: 'center', paddingVertical: Spacing.three },
  day: { borderRadius: Radius.pill, paddingHorizontal: Spacing.three, paddingVertical: 2 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.one + 2 },
  lineMine: { justifyContent: 'flex-end' },
  avatarSlot: { width: 32, alignSelf: 'flex-start' },
  otherColumn: { flex: 1, gap: 2 },
  sender: { marginLeft: Spacing.one },
  // 吹き出しの幅の上限は、外側の contentWrap で決める
  contentWrap: { maxWidth: '80%', flexShrink: 1 },
  contentPhoto: { flexShrink: 0 },
  bubble: {
    maxWidth: '100%',
    flexShrink: 1,
    paddingHorizontal: Spacing.three - 2,
    paddingVertical: Spacing.two,
    borderRadius: Radius.bubble,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.one,
  },
  bubbleDeleted: { borderStyle: 'dashed' },
  deletedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  // 写真は決まった幅なので縮めない（縮めると写真がはみ出して、横の既読・時刻を隠してしまう）
  photoColumn: { gap: Spacing.one, flexShrink: 0 },
  photo: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 返信の引用：細い枠の小さな札（左だけ太い線にはしない）
  quote: {
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    maxWidth: 240,
  },
  quoteLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  quoteText: { fontSize: 12, lineHeight: 17 },
  meta: { alignItems: 'flex-start', paddingBottom: 2 },
  metaMine: { alignItems: 'flex-end' },
  // 「既読」「編集済み」は時刻（meta）と同じくらいの小ささに
  metaJa: { fontSize: 10, lineHeight: 14 },
  reactionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
    marginLeft: Spacing.one,
  },
  reactionBarMine: {
    justifyContent: 'flex-end',
    marginLeft: 0,
    marginRight: Spacing.one,
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: Radius.pill,
    borderWidth: 1,
    minHeight: 24,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  composerColumn: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.two,
  },
  composerInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  composerIcon: { height: 44, justifyContent: 'center' },
  composerIconDisabled: { opacity: 0.5 },
  sendDisabled: { opacity: 0.4 },
  composerInput: {
    flex: 1,
    outlineStyle: 'solid',
    outlineWidth: 0,
    minHeight: 44,
    maxHeight: 140,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingTop: 10,
    paddingBottom: 10,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  progress: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
