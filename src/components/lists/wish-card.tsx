import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { PopIn, PressableScale } from '@/components/motion';
import { AppText, Icon, Stamp } from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDue, formatPrice, isOverdue } from '@/lib/lists';
import { categoryLabel, formatRatingAverage, WishCategories, type Wish, type WishRatingSummary } from '@/lib/wishes';

/** 表紙の幅（一覧のカードの左） */
const PHOTO_WIDTH = 92;

/** やりたいことの表紙（画像がなければ、種類のアイコン） */
export function WishCover({
  wish,
  url,
  iconSize = 34,
}: {
  wish: Pick<Wish, 'category' | 'cover_path'>;
  url: string | undefined;
  iconSize?: number;
}) {
  const theme = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.coverFallback, { backgroundColor: theme.surfaceMuted }]}>
      <Icon name={WishCategories[wish.category].icon} size={iconSize} color="textTertiary" />
      {wish.cover_path && url && (
        <Image
          source={{ uri: url, cacheKey: wish.cover_path }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

/** '2026-12-16T…' → '12/16' */
function shortDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * 一覧に並べる札（紙の札：墨の枠とずらした影）
 * 上に「No.01 ・ 行きたい ・ 京都」、タイトル、メモ、下に追加した人と期限。
 * 済んだものは薄くして、取り消し線と「済」のハンコ。
 */
export function WishCard({
  wish,
  number,
  coverUrl,
  creatorName,
  ratingSummary,
  commentCount = 0,
  onPress,
}: {
  wish: Wish;
  /** 一覧での番号（1 から） */
  number: number;
  coverUrl?: string;
  creatorName: string;
  /** やりたい度の平均と人数（まだ誰も評価していなければ undefined） */
  ratingSummary?: WishRatingSummary;
  /** コメントの数 */
  commentCount?: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const overdue = !wish.done && isOverdue(wish.due_date, wish.due_time);
  const hasPhoto = Boolean(wish.cover_path && !wish.done);
  const meta = [`No.${String(number).padStart(2, '0')}`, categoryLabel(wish), wish.place_name].filter(Boolean).join(' ・ ');

  const due = wish.someday ? 'いつか' : wish.due_date ? `${formatDue(wish.due_date, wish.due_time)} 予定` : '';

  // やりたい度（平均と人数）とコメント数。優先順位が一目で分かるように添える
  const socialTags = (
    <>
      <View style={styles.socialTag}>
        <Icon name={ratingSummary ? 'star' : 'star-outline'} size={13} color={ratingSummary ? 'primary' : 'textTertiary'} />
        {ratingSummary ? (
          <AppText variant="meta" color="primary">
            {formatRatingAverage(ratingSummary.average)}・{ratingSummary.count}人
          </AppText>
        ) : (
          <AppText variant="small" color="textTertiary">
            未評価
          </AppText>
        )}
      </View>
      {commentCount > 0 && (
        <View style={styles.socialTag}>
          <Icon name="chatbubble-outline" size={12} color="textSecondary" />
          <AppText variant="meta" color="textSecondary">
            {commentCount}
          </AppText>
        </View>
      )}
    </>
  );

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${categoryLabel(wish)}：${wish.title}${wish.done ? '（済）' : ''}${
        ratingSummary ? `、やりたい度 平均${formatRatingAverage(ratingSummary.average)}（${ratingSummary.count}人）` : ''
      }`}
      onPress={onPress}
      scaleTo={0.98}
      dimTo={0.92}
      style={[
        styles.card,
        wish.done
          ? { backgroundColor: theme.surfaceMuted, borderColor: theme.border }
          : { backgroundColor: theme.surface, borderColor: theme.border },
      ]}>
      {hasPhoto && (
        <View style={[styles.photo, { borderRightColor: theme.border }]}>
          <WishCover wish={wish} url={coverUrl} iconSize={26} />
        </View>
      )}

      <View style={[styles.body, wish.done && styles.bodyDone]}>
        <AppText variant="meta" color={wish.done ? 'textSecondary' : 'primary'} numberOfLines={1}>
          {meta}
        </AppText>
        <AppText
          variant="heading"
          color={wish.done ? 'textSecondary' : 'text'}
          style={wish.done && styles.strike}
          numberOfLines={2}>
          {wish.title}
        </AppText>

        {wish.done ? (
          <>
            {wish.done_at && (
              <AppText variant="small" color="textSecondary">
                {shortDate(wish.done_at)} に済
              </AppText>
            )}
            <View style={styles.tags}>{socialTags}</View>
          </>
        ) : (
          <>
            {wish.note !== '' && (
              <AppText variant="small" color="textSecondary" numberOfLines={2}>
                {wish.note}
              </AppText>
            )}
            <View style={styles.tags}>
              {creatorName !== '' && (
                <View style={[styles.tag, { borderColor: theme.border }]}>
                  <AppText variant="small">{creatorName}</AppText>
                </View>
              )}
              {due !== '' && (
                <View style={[styles.tag, styles.tagFill, { backgroundColor: overdue ? theme.dangerSoft : theme.marker }]}>
                  <AppText variant="small" color={overdue ? 'danger' : 'text'}>
                    {due}
                  </AppText>
                </View>
              )}
              {wish.price !== null && (
                <AppText variant="meta" color="textSecondary">
                  {formatPrice(wish.price)}
                </AppText>
              )}
              {wish.remind_before !== null && wish.due_date && (
                <Icon name="notifications-outline" size={13} color="textSecondary" />
              )}
              {socialTags}
            </View>
          </>
        )}
      </View>

      {wish.done && (
        <PopIn style={styles.stamp}>
          <Stamp label="済" size={42} tilt={-3} />
        </PopIn>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.large, overflow: 'hidden', flexDirection: 'row', borderWidth: 1, minHeight: 72 },
  photo: { width: PHOTO_WIDTH, minHeight: 104, borderRightWidth: 1, overflow: 'hidden' },
  coverFallback: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, paddingVertical: Spacing.three - 4, paddingHorizontal: Spacing.three - 2, gap: Spacing.one },
  bodyDone: { paddingRight: 72 },
  strike: { textDecorationLine: 'line-through' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.one + 2, marginTop: Spacing.one },
  tag: { borderRadius: Radius.pill, borderWidth: 1, paddingHorizontal: Spacing.one + 2, paddingVertical: 1 },
  tagFill: { borderRadius: Radius.pill, borderWidth: 0, paddingVertical: 2 },
  socialTag: { flexDirection: 'row', alignItems: 'center', gap: Spacing.half + 1 },
  stamp: { position: 'absolute', right: Spacing.three - 2, top: 0, bottom: 0, justifyContent: 'center' },
});
