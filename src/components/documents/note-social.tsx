/** ノートの「いいね」と「コメント」（読む画面の下に出す） */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MemberAvatar } from '@/components/member-avatar';
import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { AppText, ErrorText, Icon, IconButton, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { formatDateTime } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import {
  addNoteComment,
  deleteNoteComment,
  fetchNoteComments,
  fetchNoteLikes,
  setNoteLike,
  subscribeToNoteSocial,
  type NoteComment,
  type NoteLike,
} from '@/lib/note-social';
import { useSpace } from '@/lib/space-context';

export function NoteSocial({ documentId, authorId }: { documentId: string; authorId: string }) {
  const theme = useTheme();
  const type = useTypography();
  const userId = useUserId();
  const { members, memberName } = useSpace();
  const [likes, setLikes] = useState<NoteLike[]>([]);
  const [comments, setComments] = useState<NoteComment[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [loadedLikes, loadedComments] = await Promise.all([
        fetchNoteLikes(documentId),
        fetchNoteComments(documentId),
      ]);
      setLikes(loadedLikes);
      setComments(loadedComments);
      setError(null);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [documentId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => subscribeToNoteSocial(documentId, load), [documentId, load]);

  const liked = likes.some((l) => l.user_id === userId);
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const likerNames = likes.map((l) => (l.user_id === userId ? '自分' : memberName(l.user_id)));

  async function toggleLike() {
    if (!userId) return;
    const next = !liked;
    // 先に画面を変えて、あとから保存する（失敗したら読み直す）
    setLikes((list) =>
      next
        ? [...list, { document_id: documentId, user_id: userId, created_at: new Date().toISOString() }]
        : list.filter((l) => l.user_id !== userId),
    );
    try {
      await setNoteLike(documentId, userId, next);
    } catch (e) {
      setError(toMessage(e));
      load();
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      await addNoteComment(documentId, body);
      setDraft('');
      await load();
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function remove(comment: NoteComment) {
    if (!(await confirm('コメントを削除', 'このコメントを削除しますか？元に戻せません。', '削除する'))) return;
    try {
      await deleteNoteComment(comment.id);
      await load();
    } catch (e) {
      setError(toMessage(e));
    }
  }

  return (
    <View style={styles.root}>
      {/* いいね */}
      <View style={[styles.likeRow, { borderColor: theme.border }]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={liked ? 'いいねを取り消す' : 'いいね'}
          accessibilityState={{ selected: liked }}
          onPress={toggleLike}
          scaleTo={0.9}
          style={[
            styles.likeButton,
            {
              borderColor: liked ? theme.primary : theme.border,
              backgroundColor: liked ? theme.primary : theme.surface,
            },
          ]}>
          {liked ? (
            <PopIn key="on">
              <Icon name="heart" size={18} color="onPrimary" />
            </PopIn>
          ) : (
            <Icon name="heart-outline" size={18} color="text" />
          )}
          <AppText variant="label" color={liked ? 'onPrimary' : 'text'}>
            いいね{likes.length ? ` ${likes.length}` : ''}
          </AppText>
        </PressableScale>
        <View style={styles.likers}>
          {likes.length > 0 && (
            <View style={styles.avatars}>
              {likes.slice(0, 5).map((l, i) => (
                <View
                  key={l.user_id}
                  style={[styles.liker, i > 0 && styles.likerOverlap, { borderColor: theme.background }]}>
                  <MemberAvatar userId={l.user_id} name={memberName(l.user_id)} size={24} />
                </View>
              ))}
            </View>
          )}
          <AppText variant="small" color="textSecondary" numberOfLines={2} style={styles.flex}>
            {likes.length === 0
              ? 'まだいいねがありません'
              : likerNames.length <= 2
                ? `${likerNames.join('、')} がいいねしました`
                : `${likerNames.slice(0, 2).join('、')} ほか ${likerNames.length - 2} 人がいいねしました`}
          </AppText>
        </View>
      </View>

      {/* コメント */}
      <SectionTitle icon="chatbubble-outline" title={`コメント ${comments.length}`} />
      {comments.length === 0 && <AppText color="textTertiary">ノートの感想を書いてみましょう。</AppText>}
      {comments.map((comment, i) => {
        const mine = comment.user_id === userId;
        return (
          <FadeInView key={comment.id} index={i} style={styles.comment}>
            <MemberAvatar userId={comment.user_id} name={memberName(comment.user_id)} size={32} />
            <View style={[styles.commentBody, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.commentHead}>
                <AppText variant="label">{mine ? '自分' : memberName(comment.user_id)}</AppText>
                <AppText variant="meta" color="textTertiary">
                  {formatDateTime(comment.created_at)}
                </AppText>
                {(mine || isOwner || authorId === userId) && (
                  <View style={styles.commentDelete}>
                    <IconButton
                      name="close"
                      label="コメントを削除"
                      size={16}
                      color="textTertiary"
                      onPress={() => remove(comment)}
                    />
                  </View>
                )}
              </View>
              <AppText selectable>{comment.body}</AppText>
            </View>
          </FadeInView>
        );
      })}

      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="コメントを書く…"
          placeholderTextColor={theme.textTertiary}
          onSubmitEditing={send}
          submitBehavior="submit"
          returnKeyType="send"
          maxLength={500}
          accessibilityLabel="コメントを書く"
          style={[
            styles.input,
            type.body,
            { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="コメントを送る"
          onPress={send}
          disabled={!draft.trim() || sending}
          scaleTo={0.9}
          style={[
            styles.send,
            { backgroundColor: theme.primary, borderColor: theme.primary, opacity: !draft.trim() || sending ? 0.4 : 1 },
          ]}>
          <Icon name="arrow-up" size={20} color="onPrimary" />
        </PressableScale>
      </View>
      <ErrorText message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { gap: Spacing.three - 4 },
  likeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    paddingVertical: Spacing.three - 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  likeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    height: 40,
  },
  likers: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  avatars: { flexDirection: 'row' },
  liker: { borderWidth: 2, borderRadius: 999 },
  likerOverlap: { marginLeft: -Spacing.two },
  comment: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  commentBody: {
    flex: 1,
    borderRadius: Radius.bubble,
    borderWidth: 1,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three - 4,
    gap: Spacing.half,
  },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  commentDelete: { marginLeft: 'auto' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  input: {
    flex: 1,
    borderRadius: Radius.pill,
    borderWidth: 1,
    minHeight: 44,
    paddingHorizontal: Spacing.three - 2,
    paddingVertical: Spacing.two,
  },
  send: {
    borderRadius: Radius.round,
    borderWidth: 1,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
