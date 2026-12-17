import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { PopIn, PressableScale } from '@/components/motion';

import { AppText, Icon, type IconName } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDateTime, formatDue, isOverdue } from '@/lib/lists';
import { categoryLabel, WishCategories, type Wish } from '@/lib/wishes';

export const WISH_CARD_HEIGHT = 116;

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
    <View style={[StyleSheet.absoluteFill, styles.coverFallback, { backgroundColor: theme.primarySoft }]}>
      <Icon name={WishCategories[wish.category].icon} size={iconSize} color="primary" />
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

/** 一覧に並べる、横長のカード */
export function WishCard({ wish, coverUrl, onPress }: { wish: Wish; coverUrl?: string; onPress: () => void }) {
  const theme = useTheme();
  const category = WishCategories[wish.category];
  const overdue = !wish.done && isOverdue(wish.due_date, wish.due_time);

  const meta: { icon: IconName; label: string; warn?: boolean; fixed?: boolean }[] = [];
  if (wish.done && wish.done_at) meta.push({ icon: 'checkmark-circle-outline', label: `${formatDateTime(wish.done_at)} 完了`, fixed: true });
  else if (wish.someday) meta.push({ icon: 'infinite-outline', label: 'いつか', fixed: true });
  else if (wish.due_date) meta.push({ icon: 'calendar-outline', label: formatDue(wish.due_date, wish.due_time), warn: overdue, fixed: true });
  if (wish.place_name) meta.push({ icon: 'location-outline', label: wish.place_name });
  if (wish.remind_before !== null && !wish.done) meta.push({ icon: 'notifications-outline', label: '' });

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${categoryLabel(wish)}：${wish.title}`}
      onPress={onPress}
      scaleTo={0.98}
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: wish.done ? 0.85 : 1,
        },
      ]}>
      <View style={styles.cover}>
        <WishCover wish={wish} url={coverUrl} />
        {wish.done && (
          <PopIn style={[styles.doneBadge, { backgroundColor: theme.primary }]}>
            <Icon name="checkmark" size={14} color="onPrimary" />
          </PopIn>
        )}
      </View>

      <View style={styles.body}>
        <View style={styles.category}>
          <Icon name={category.icon} size={13} color="primary" />
          <AppText variant="small" color="primary" numberOfLines={1} style={styles.categoryText}>
            {categoryLabel(wish)}
          </AppText>
        </View>
        <AppText
          variant="heading"
          numberOfLines={2}
          color={wish.done ? 'textSecondary' : 'text'}
          style={styles.title}>
          {wish.title}
        </AppText>
        {meta.length > 0 && (
          <View style={styles.meta}>
            {meta.map((m) => (
              <View key={m.icon} style={[styles.metaItem, (m.label === '' || m.fixed) && styles.metaFixed]}>
                <Icon name={m.icon} size={12} color={m.warn ? 'danger' : 'textTertiary'} />
                {m.label !== '' && (
                  <AppText variant="small" color={m.warn ? 'danger' : 'textSecondary'} numberOfLines={1} style={styles.shrink}>
                    {m.label}
                  </AppText>
                )}
              </View>
            ))}
          </View>
        )}
      </View>
      <View style={styles.chevron}>
        <Icon name="chevron-forward" size={16} color="textTertiary" />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    height: WISH_CARD_HEIGHT,
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radius.large,
    overflow: 'hidden',
  },
  cover: { width: WISH_CARD_HEIGHT, height: '100%' },
  coverFallback: { alignItems: 'center', justifyContent: 'center' },
  doneBadge: {
    position: 'absolute',
    top: Spacing.two,
    left: Spacing.two,
    width: 24,
    height: 24,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    paddingVertical: Spacing.two + 2,
    paddingLeft: Spacing.three - 2,
    gap: 2,
    justifyContent: 'center',
  },
  category: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  categoryText: { flexShrink: 1 },
  title: { lineHeight: 22 },
  meta: { flexDirection: 'row', flexWrap: 'nowrap', gap: Spacing.three - 4, marginTop: 2, overflow: 'hidden' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1, minWidth: 0 },
  metaFixed: { flexShrink: 0 },
  shrink: { flexShrink: 1 },
  chevron: { justifyContent: 'center', paddingHorizontal: Spacing.two },
});
