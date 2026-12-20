/**
 * 日記の詳しい表示（下から出てくるシート）
 * 気分・日付・ブックマーク・削除・編集、本文、写真、コメント
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberAvatar } from '@/components/member-avatar';
import { MoodMark } from '@/components/mood-mark';
import { AppText, ErrorText, Icon } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { usePhotoUrls } from '@/lib/albums';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import {
  addDiaryComment,
  deleteDiaryComment,
  diaryPhotos,
  fetchDiaryComments,
  subscribeToDiaryComments,
  fetchDiaryReactions,
  setDiaryReaction,
  subscribeToDiaryReactions,
  type DiaryComment,
  type DiaryReaction,
  type DiaryReactionKind,
} from '@/lib/diary';
import { deleteDocument, formatDateTime, type Document, type MoodKey } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { removeNotePhotos } from '@/lib/note-photos';
import { useSpace } from '@/lib/space-context';

import { ReactionBar } from './diary-reactions';

export type DiaryEntry = {
  userId: string;
  date: string;
  mood: MoodKey | null;
  doc: Document | null;
  /** 日記の id（本文が見えない日記でも、気分へのリアクションに使う） */
  docId: string | null;
};

export function DiarySheet({
  entry,
  bookmarked,
  onToggleBookmark,
  onClose,
  onDeleted,
  onReacted,
}: {
  entry: DiaryEntry | null;
  bookmarked: boolean;
  onToggleBookmark: (doc: Document) => void;
  onClose: () => void;
  onDeleted: () => void;
  /** リアクションしたとき（表の印を更新するため） */
  onReacted?: () => void;
}) {
  const theme = useTheme();
  const type = useTypography();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();
  const [comments, setComments] = useState<DiaryComment[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reactions, setReactions] = useState<DiaryReaction[]>([]);
  const doc = entry?.doc ?? null;
  const docId = doc?.id ?? null;
  const targetId = entry?.docId ?? docId;

  useEffect(() => {
    if (!targetId) return;
    let active = true;
    const load = () =>
      fetchDiaryReactions([targetId])
        .then((list) => active && setReactions(list))
        .catch((e) => active && setError(toMessage(e)));
    load();
    const stop = subscribeToDiaryReactions(load);
    return () => {
      active = false;
      stop();
    };
  }, [targetId]);

  async function react(commentId: string | null, kind: DiaryReactionKind | null) {
    if (!targetId) return;
    // 先に画面を変えてから保存する
    setReactions((current) => [
      ...current.filter((r) => !(r.user_id === userId && r.comment_id === commentId)),
      ...(kind
        ? [
            {
              id: `temp-${Date.now()}`,
              document_id: targetId,
              comment_id: commentId,
              user_id: userId,
              reaction: kind,
            },
          ]
        : []),
    ]);
    try {
      await setDiaryReaction({ documentId: targetId, commentId }, userId, kind);
      onReacted?.();
    } catch (e) {
      setError(toMessage(e));
      fetchDiaryReactions([targetId])
        .then(setReactions)
        .catch(() => undefined);
    }
  }
  const photos = diaryPhotos(doc);
  const urls = usePhotoUrls(photos.map((p) => p.path));

  useEffect(() => {
    if (!docId) return;
    let active = true;
    const load = () =>
      fetchDiaryComments(docId)
        .then((list) => active && setComments(list))
        .catch((e) => active && setError(toMessage(e)));
    load();
    const stop = subscribeToDiaryComments(docId, load);
    return () => {
      active = false;
      stop();
    };
  }, [docId]);

  if (!entry) return null;
  const mine = entry.userId === userId;
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canDelete = doc !== null && (mine || (isOwner && doc.visibility === 'space'));
  const [y, m, d] = entry.date.split('-');

  function close() {
    setComments([]);
    setReactions([]);
    setDraft('');
    setError(null);
    onClose();
  }

  async function send() {
    if (!doc || !draft.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await addDiaryComment(doc.id, draft);
      setDraft('');
      setComments(await fetchDiaryComments(doc.id));
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function removeComment(comment: DiaryComment) {
    if (!(await confirm('コメントを削除', 'このコメントを削除しますか？', '削除する'))) return;
    try {
      await deleteDiaryComment(comment.id);
      setComments((current) => current.filter((c) => c.id !== comment.id));
    } catch (e) {
      setError(toMessage(e));
    }
  }

  async function removeDiary() {
    if (!doc) return;
    if (!(await confirm('日記を削除', `${Number(m)}/${Number(d)} の日記を削除しますか？元に戻せません。`, '削除する')))
      return;
    try {
      await deleteDocument(doc.id);
      await removeNotePhotos(photos.flatMap((p) => [p.path, p.thumb ?? ''].filter(Boolean))).catch(() => undefined);
      close();
      onDeleted();
    } catch (e) {
      setError(toMessage(e));
    }
  }

  function edit() {
    if (!doc) return;
    close();
    router.push({
      pathname: '/space/[spaceId]/diary-form',
      params: { spaceId, docId: doc.id, date: entry!.date },
    });
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <Pressable accessibilityLabel="閉じる" style={styles.backdrop} onPress={close} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              borderColor: theme.border,
              paddingBottom: insets.bottom + Spacing.two,
            },
          ]}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.topRow}>
              {entry.mood ? (
                <MoodMark mood={entry.mood} size={44} />
              ) : (
                <Icon name="ellipse-outline" size={40} color="textTertiary" />
              )}
              <AppText variant="title" style={styles.flex}>
                {`${y}/${m}/${d}`}
              </AppText>
              {doc && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={bookmarked ? 'ブックマークを外す' : 'ブックマーク'}
                  hitSlop={8}
                  onPress={() => onToggleBookmark(doc)}
                  style={styles.iconButton}>
                  <Icon
                    name={bookmarked ? 'bookmark' : 'bookmark-outline'}
                    size={24}
                    color={bookmarked ? 'primary' : 'textSecondary'}
                  />
                </Pressable>
              )}
              {canDelete && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="日記を削除"
                  hitSlop={8}
                  onPress={removeDiary}
                  style={styles.iconButton}>
                  <Icon name="trash-outline" size={24} color="danger" />
                </Pressable>
              )}
              {mine && doc && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="日記を編集"
                  hitSlop={8}
                  onPress={edit}
                  style={styles.iconButton}>
                  <Icon name="pencil" size={22} color="primary" />
                </Pressable>
              )}
            </View>

            {targetId && (
              <ReactionBar
                reactions={reactions.filter((r) => r.comment_id === null)}
                userId={userId}
                canReact={!mine}
                onPick={(kind) => react(null, kind)}
                showNames
              />
            )}

            <View style={styles.author}>
              <MemberAvatar userId={entry.userId} name={memberName(entry.userId)} size={36} />
              <AppText variant="heading">
                {mine ? `${memberName(entry.userId)}（自分）` : memberName(entry.userId)}
              </AppText>
            </View>

            <View style={[styles.bodyBox, { backgroundColor: theme.surfaceMuted }]}>
              {doc ? (
                <>
                  {doc.visibility === 'private' && (
                    <View style={styles.privateRow}>
                      <Icon name="lock-closed-outline" size={13} color="textTertiary" />
                      <AppText variant="small" color="textTertiary">
                        内容は自分だけに見えています
                      </AppText>
                    </View>
                  )}
                  <AppText selectable>{doc.body.trim() || '（日記は書かれていません）'}</AppText>
                </>
              ) : (
                <View style={styles.privateRow}>
                  <Icon name="lock-closed-outline" size={16} color="textTertiary" />
                  <AppText color="textSecondary">日記の内容は非公開です。気分だけが見えています。</AppText>
                </View>
              )}
            </View>

            {photos.length > 0 && (
              <View style={styles.photoRow}>
                {photos.map((photo) => (
                  <View key={photo.path} style={[styles.photo, { backgroundColor: theme.surfaceMuted }]}>
                    {urls[photo.path] && (
                      <Image source={{ uri: urls[photo.path] }} contentFit="cover" style={StyleSheet.absoluteFill} />
                    )}
                  </View>
                ))}
              </View>
            )}

            {doc && (
              <View style={styles.comments}>
                <AppText variant="title">コメント</AppText>
                {comments.length === 0 && (
                  <AppText variant="small" color="textTertiary">
                    まだコメントはありません。
                  </AppText>
                )}
                {comments.map((c) => {
                  const removable = c.user_id === userId || mine || isOwner;
                  return (
                    <Pressable
                      key={c.id}
                      onLongPress={removable ? () => removeComment(c) : undefined}
                      style={styles.comment}>
                      <MemberAvatar userId={c.user_id} name={memberName(c.user_id)} size={30} />
                      <View style={styles.commentBody}>
                        <View style={styles.commentHead}>
                          <AppText variant="label">{memberName(c.user_id)}</AppText>
                          <AppText variant="small" color="textTertiary">
                            {formatDateTime(c.created_at)}
                          </AppText>
                        </View>
                        <AppText selectable>{c.body}</AppText>
                        <ReactionBar
                          reactions={reactions.filter((r) => r.comment_id === c.id)}
                          userId={userId}
                          canReact={c.user_id !== userId}
                          onPick={(kind) => react(c.id, kind)}
                          compact
                        />
                      </View>
                      {removable && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="コメントを削除"
                          hitSlop={8}
                          onPress={() => removeComment(c)}>
                          <Icon name="close" size={16} color="textTertiary" />
                        </Pressable>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
            <ErrorText message={error} />
          </ScrollView>

          {doc && (
            <View style={styles.inputRow}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="コメントを入力"
                placeholderTextColor={theme.textTertiary}
                maxLength={500}
                multiline
                style={[styles.input, type.body, { color: theme.text, backgroundColor: theme.surfaceMuted }]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="送信"
                onPress={send}
                disabled={!draft.trim() || sending}
                hitSlop={8}
                style={{ opacity: draft.trim() ? 1 : 0.4 }}>
                <Icon name="paper-plane-outline" size={26} color="primary" />
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    height: '80%',
    borderTopWidth: 1.5,
    overflow: 'hidden',
    width: '100%',
    maxWidth: MaxContentWidth + 40,
    alignSelf: 'center',
  },
  content: { padding: Spacing.four - 4, gap: Spacing.three },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  iconButton: { padding: Spacing.one },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  bodyBox: {
    borderRadius: Radius.large,
    padding: Spacing.three + 4,
    gap: Spacing.two,
  },
  privateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  photo: {
    width: 96,
    height: 96,
    borderRadius: Radius.medium,
    overflow: 'hidden',
  },
  comments: { gap: Spacing.three, marginTop: Spacing.two },
  comment: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two + 2,
  },
  commentBody: { flex: 1, gap: Spacing.one },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four - 4,
    paddingTop: Spacing.two,
  },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    borderRadius: Radius.large,
    paddingHorizontal: Spacing.three,
    paddingTop: 12,
    paddingBottom: 12,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
