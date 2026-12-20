import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MemberAvatar } from '@/components/member-avatar';
import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { AppText, Card, ErrorText, Icon, IconButton, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/lists';
import { useSpace } from '@/lib/space-context';
import {
  addWishComment,
  clearWishRating,
  deleteWishComment,
  fetchWishComments,
  fetchWishRatings,
  formatRatingAverage,
  setWishRating,
  subscribeToWishes,
  summarizeWishRatings,
  type WishComment,
  type WishRating,
} from '@/lib/wishes';

/** やりたい度の言葉（1〜5） */
const RatingLabels: Record<number, string> = {
  1: 'いつかでいい',
  2: 'できれば',
  3: 'やりたい',
  4: 'かなりやりたい',
  5: 'いちばんやりたい',
};

/** 星を 5 つ並べる（value の数だけ塗る） */
function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? 'primary' : 'textTertiary'} />
      ))}
    </View>
  );
}

/**
 * やりたいこと詳細の「やりたい度」と「コメント」
 * メンバー各自が 1〜5 で評価でき、平均とメンバーごとの評価が見える。
 * コメントはメンバーが書けて、自分のもの（owner は全部）を消せる。
 */
export function WishSocial({ wishId }: { wishId: string }) {
  const theme = useTheme();
  const type = useTypography();
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();
  const [ratings, setRatings] = useState<WishRating[]>([]);
  const [comments, setComments] = useState<WishComment[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [loadedRatings, loadedComments] = await Promise.all([fetchWishRatings(wishId), fetchWishComments(wishId)]);
      setRatings(loadedRatings);
      setComments(loadedComments);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [wishId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 友達が評価・コメントしたら、すぐ読み直す
  useEffect(() => subscribeToWishes(spaceId, load), [spaceId, load]);

  const summary = summarizeWishRatings(ratings)[wishId];
  const myRating = ratings.find((r) => r.user_id === userId)?.rating ?? 0;
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');

  // メンバー全員を、評価の高い順（未評価は後ろ）に並べる
  const memberRows = members
    .map((member) => ({
      userId: member.user_id,
      name: member.user_id === userId ? '自分' : memberName(member.user_id),
      rating: ratings.find((r) => r.user_id === member.user_id)?.rating ?? 0,
    }))
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name, 'ja'));

  async function rate(value: number) {
    if (busy || !userId) return;
    setBusy(true);
    setError(null);
    // 先に画面へ反映して、あとから読み直してそろえる
    const next =
      value === myRating
        ? ratings.filter((r) => r.user_id !== userId)
        : [
            ...ratings.filter((r) => r.user_id !== userId),
            { wish_id: wishId, space_id: spaceId, user_id: userId, rating: value, created_at: '', updated_at: '' },
          ];
    setRatings(next);
    try {
      if (value === myRating) await clearWishRating(wishId, userId);
      else await setWishRating(spaceId, wishId, userId, value);
      await load();
    } catch (e) {
      setError(toMessage(e));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function sendComment() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      await addWishComment(spaceId, wishId, body);
      setDraft('');
      await load();
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function removeComment(comment: WishComment) {
    const ok = await confirm('コメントを削除', 'このコメントを削除しますか？元に戻せません。', '削除する');
    if (!ok) return;
    setError(null);
    try {
      await deleteWishComment(comment.id);
      await load();
    } catch (e) {
      setError(toMessage(e));
    }
  }

  return (
    <>
      {/* やりたい度 */}
      <Card style={styles.section}>
        <SectionTitle
          icon="star-outline"
          title="やりたい度"
          right={
            summary ? (
              <AppText variant="meta" color="primary">
                平均 {formatRatingAverage(summary.average)} / 5・{summary.count}人
              </AppText>
            ) : (
              <AppText variant="small" color="textTertiary">
                まだ評価がありません
              </AppText>
            )
          }
        />

        <View style={styles.myRating}>
          <AppText variant="label" color="textSecondary">
            自分の評価
          </AppText>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <PressableScale
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`やりたい度 ${n}（${RatingLabels[n]}）`}
                accessibilityState={{ selected: myRating === n }}
                disabled={busy}
                scaleTo={0.88}
                hitSlop={6}
                onPress={() => rate(n)}
                style={styles.starButton}>
                {n <= myRating ? (
                  <PopIn key={`on-${myRating}`}>
                    <Icon name="star" size={28} color="primary" />
                  </PopIn>
                ) : (
                  <Icon name="star-outline" size={28} color="textTertiary" />
                )}
              </PressableScale>
            ))}
          </View>
          <AppText variant="small" color={myRating ? 'primary' : 'textTertiary'}>
            {myRating ? `${myRating}・${RatingLabels[myRating]}` : '星を押して評価'}
          </AppText>
        </View>
        {myRating > 0 && (
          <AppText variant="small" color="textTertiary">
            もう一度同じ星を押すと、評価を取り消せます。
          </AppText>
        )}

        {/* メンバーごとの評価 */}
        <View style={styles.memberList}>
          {memberRows.map((row) => (
            <View key={row.userId} style={styles.memberRow}>
              <MemberAvatar userId={row.userId} name={row.name} size={24} />
              <AppText variant="small" style={styles.flex} numberOfLines={1}>
                {row.name}
              </AppText>
              {row.rating > 0 ? (
                <>
                  <Stars value={row.rating} size={13} />
                  <AppText variant="meta" color="textSecondary">
                    {row.rating}
                  </AppText>
                </>
              ) : (
                <AppText variant="small" color="textTertiary">
                  未評価
                </AppText>
              )}
            </View>
          ))}
        </View>
      </Card>

      {/* コメント */}
      <View style={styles.comments}>
        <SectionTitle icon="chatbubble-outline" title={`コメント ${comments.length}`} />
        {comments.length === 0 && (
          <AppText color="textTertiary">最初のコメントを書いてみましょう。</AppText>
        )}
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
                  {(mine || isOwner) && (
                    <View style={styles.commentDelete}>
                      <IconButton
                        name="close"
                        label="コメントを削除"
                        size={16}
                        color="textTertiary"
                        onPress={() => removeComment(comment)}
                      />
                    </View>
                  )}
                </View>
                <AppText>{comment.body}</AppText>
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
            onSubmitEditing={sendComment}
            submitBehavior="submit"
            returnKeyType="send"
            maxLength={500}
            accessibilityLabel="コメントを書く"
            style={[
              styles.composerInput,
              type.body,
              { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="コメントを送る"
            onPress={sendComment}
            disabled={!draft.trim() || sending}
            scaleTo={0.9}
            style={[
              styles.sendButton,
              { backgroundColor: theme.primary, borderColor: theme.primary, opacity: !draft.trim() || sending ? 0.4 : 1 },
            ]}>
            <Icon name="arrow-up" size={20} color="onPrimary" />
          </PressableScale>
        </View>
        <ErrorText message={error} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: Spacing.three - 4 },
  myRating: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4, flexWrap: 'wrap' },
  stars: { flexDirection: 'row', alignItems: 'center', gap: Spacing.half },
  starButton: { padding: Spacing.half },
  memberList: { gap: Spacing.two },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  comments: { gap: Spacing.three - 4 },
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
  composerInput: {
    flex: 1,
    borderRadius: Radius.pill,
    borderWidth: 1,
    minHeight: 44,
    paddingHorizontal: Spacing.three - 2,
    paddingVertical: Spacing.two,
  },
  sendButton: {
    borderRadius: Radius.round,
    borderWidth: 1,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
