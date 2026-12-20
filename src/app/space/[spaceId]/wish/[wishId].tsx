import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { MapEmbed } from '@/components/lists/map-embed';
import { WishCover } from '@/components/lists/wish-card';
import { WishSocial } from '@/components/lists/wish-social';
import { MemberAvatar } from '@/components/member-avatar';
import { enterFade, FadeInView, PopIn, PressableScale } from '@/components/motion';
import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorText,
  Icon,
  IconButton,
  Loading,
  Screen,
  SectionTitle,
  Stamp,
  type IconName,
} from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { syncListReminders } from '@/lib/list-reminders';
import { formatDateTime, formatDue, formatPrice, isOverdue, isWebUrl, reminderLabel } from '@/lib/lists';
import { useSpace } from '@/lib/space-context';
import {
  categoryLabel,
  fetchWish,
  fetchWishPhotos,
  mapOpenUrl,
  mapQuery,
  subscribeToWishes,
  updateWish,
  useCoverUrls,
  WishCategories,
  type Wish,
  type WishPhoto,
} from '@/lib/wishes';

/** やりたいことの詳細 */
export default function WishScreen() {
  const { wishId } = useLocalSearchParams<{ wishId: string }>();
  const { spaceId, memberName } = useSpace();
  const theme = useTheme();
  const [wish, setWish] = useState<Wish | null>(null);
  const [photos, setPhotos] = useState<WishPhoto[]>([]);
  /** 大きく見せている写真（null なら 1 枚目） */
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = useCoverUrls([wish?.cover_path, ...photos.map((p) => p.path)]);

  const load = useCallback(async () => {
    try {
      const [loaded, loadedPhotos] = await Promise.all([fetchWish(wishId), fetchWishPhotos(wishId)]);
      setWish(loaded);
      setPhotos(loadedPhotos);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setLoading(false);
    }
  }, [wishId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => subscribeToWishes(spaceId, load), [spaceId, load]);

  async function toggleDone() {
    if (!wish) return;
    setBusy(true);
    setError(null);
    try {
      await updateWish(wish.id, { done: !wish.done });
      await load();
      if (wish.remind_before !== null) syncListReminders();
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;
  if (!wish) {
    return <EmptyState icon="search-outline" title="見つかりません" message="削除された可能性があります。" />;
  }

  const category = WishCategories[wish.category];
  const query = mapQuery(wish);
  const overdue = !wish.done && isOverdue(wish.due_date, wish.due_time);
  const heroPath = (selected && photos.some((p) => p.path === selected) ? selected : null) ?? photos[0]?.path ?? wish.cover_path;
  const heroUrl = heroPath ? urls[heroPath] : undefined;

  const facts: { icon: IconName; label: string; value: string; warn?: boolean }[] = [];
  if (wish.someday) facts.push({ icon: 'infinite-outline', label: '期限', value: 'いつか' });
  else if (wish.due_date)
    facts.push({ icon: 'calendar-outline', label: '期限', value: formatDue(wish.due_date, wish.due_time), warn: overdue });
  if (wish.due_date && wish.remind_before !== null)
    facts.push({ icon: 'notifications-outline', label: '通知', value: reminderLabel(wish.remind_before, Boolean(wish.due_time)) });
  if (wish.price !== null) facts.push({ icon: 'pricetag-outline', label: '値段', value: formatPrice(wish.price) });

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: categoryLabel(wish),
          headerRight: () => (
            <IconButton
              name="create-outline"
              label="編集"
              onPress={() => router.push({ pathname: '/space/[spaceId]/wish-form', params: { spaceId, wishId } })}
            />
          ),
        }}
      />

      {/* 写真（1 枚目が表紙。下の小さい写真を押すと大きく見られる） */}
      <View style={[styles.hero, { borderColor: theme.border }]}>
        <Animated.View key={heroPath ?? 'none'} entering={enterFade()} style={StyleSheet.absoluteFill}>
          <WishCover wish={{ category: wish.category, cover_path: heroPath }} url={heroUrl} iconSize={56} />
        </Animated.View>
        {photos.length > 1 && (
          <View style={[styles.count, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AppText variant="meta">
              {String(Math.max(1, photos.findIndex((p) => p.path === heroPath) + 1)).padStart(2, '0')} /{' '}
              {String(photos.length).padStart(2, '0')}
            </AppText>
          </View>
        )}
      </View>
      {photos.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
          {photos.map((photo, index) => {
            const active = photo.path === heroPath;
            return (
              <PressableScale
                key={photo.id}
                scaleTo={0.94}
                accessibilityRole="button"
                accessibilityLabel={`${index + 1}枚目の写真`}
                accessibilityState={{ selected: active }}
                onPress={() => setSelected(photo.path)}
                style={[
                  styles.thumb,
                  { borderColor: active ? theme.primary : theme.border, backgroundColor: theme.surfaceMuted },
                  active && { borderWidth: 2 },
                ]}>
                {urls[photo.path] && (
                  <Image
                    source={{ uri: urls[photo.path], cacheKey: photo.path }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                )}
              </PressableScale>
            );
          })}
        </ScrollView>
      )}

      {/* ○○たい のタグ・タイトル・メモ */}
      <FadeInView index={0} style={styles.headline}>
        <View style={styles.chips}>
          <Chip icon={category.icon} label={categoryLabel(wish)} selected />
          {wish.place_name !== '' && (
            <AppText variant="meta" color="primary" numberOfLines={1} style={styles.flex}>
              {wish.place_name}
            </AppText>
          )}
        </View>
        <View style={styles.titleRow}>
          <AppText
            variant="display"
            color={wish.done ? 'textSecondary' : 'text'}
            style={[styles.flex, wish.done && styles.strike]}>
            {wish.title}
          </AppText>
          {wish.done && (
            <PopIn>
              <Stamp label="済" size={48} tilt={-3} />
            </PopIn>
          )}
        </View>
        {wish.note !== '' && <AppText color="textSecondary">{wish.note}</AppText>}
      </FadeInView>

      {/* 期限・通知（・値段） */}
      {facts.length > 0 && (
        <FadeInView index={1}>
          <Card style={styles.facts}>
          {facts.map((f) => (
            <View key={f.label} style={styles.fact}>
              <Icon name={f.icon} size={18} color={f.warn ? 'danger' : 'primary'} />
              <AppText variant="label" color="textSecondary" style={styles.factLabel}>
                {f.label}
              </AppText>
              <AppText variant="meta" color={f.warn ? 'danger' : 'text'} style={[styles.flex, styles.factValue]}>
                {f.value}
              </AppText>
            </View>
          ))}
          </Card>
        </FadeInView>
      )}

      {/* 場所の名前・地図 */}
      {query !== '' && (
        <FadeInView index={2}>
          <Card style={styles.section}>
          <SectionTitle icon="location-outline" title={wish.place_name || '場所'} />
          {wish.place_address !== '' && (
            <AppText variant="small" color="textSecondary">
              {wish.place_address}
            </AppText>
          )}
          <MapEmbed query={query} />
          <Button
            title="Google マップで開く"
            icon="map-outline"
            variant="secondary"
            compact
            onPress={() => Linking.openURL(mapOpenUrl(query))}
          />
          </Card>
        </FadeInView>
      )}

      {isWebUrl(wish.url) && (
        <PressableScale accessibilityRole="link" onPress={() => Linking.openURL(wish.url.trim())}>
          <Card style={styles.link}>
            <Icon name="link-outline" size={18} color="primary" />
            <AppText color="primary" numberOfLines={1} style={styles.flex}>
              {wish.url}
            </AppText>
            <Icon name="open-outline" size={16} color="primary" />
          </Card>
        </PressableScale>
      )}

      <Button
        title={wish.done ? '済をとりけす' : '済にする'}
        icon={wish.done ? 'arrow-undo-outline' : 'checkmark-circle-outline'}
        variant={wish.done ? 'ghost' : 'primary'}
        onPress={toggleDone}
        loading={busy}
      />
      <ErrorText message={error} />

      {/* やりたい度（5段階評価）とコメント */}
      <FadeInView index={3} style={styles.social}>
        <WishSocial wishId={wish.id} />
      </FadeInView>

      <View style={styles.history}>
        <View style={styles.historyLine}>
          <MemberAvatar userId={wish.created_by} name={memberName(wish.created_by) || '?'} size={22} />
          <AppText variant="small" color="textSecondary">
            {memberName(wish.created_by)}が追加
          </AppText>
          <AppText variant="meta" color="textSecondary">
            {formatDateTime(wish.created_at)}
          </AppText>
        </View>
        {wish.done && wish.done_at && (
          <View style={styles.historyLine}>
            <Icon name="checkmark-circle-outline" size={20} color="primary" />
            <AppText variant="small" color="textSecondary">
              {wish.done_by ? `${memberName(wish.done_by)}が済にした` : '済'}
            </AppText>
            <AppText variant="meta" color="textSecondary">
              {formatDateTime(wish.done_at)}
            </AppText>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: Radius.large, width: '100%', aspectRatio: 16 / 9, borderWidth: 1, overflow: 'hidden' },
  count: {
    borderRadius: Radius.pill,
    position: 'absolute',
    right: Spacing.two,
    bottom: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    borderWidth: 1,
  },
  thumbs: { gap: Spacing.two },
  thumb: { borderRadius: Radius.small, width: 64, height: 64, borderWidth: 1, overflow: 'hidden' },
  headline: { gap: Spacing.two },
  chips: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  strike: { textDecorationLine: 'line-through' },
  factValue: { fontSize: 13 },
  facts: { gap: Spacing.three - 4 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  factLabel: { width: 40 },
  flex: { flex: 1 },
  section: { gap: Spacing.three - 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  social: { gap: Spacing.three },
  history: { gap: Spacing.two, paddingHorizontal: Spacing.one },
  historyLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
