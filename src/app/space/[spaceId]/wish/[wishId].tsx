import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { MapEmbed } from '@/components/lists/map-embed';
import { WishCover } from '@/components/lists/wish-card';
import { MemberAvatar } from '@/components/member-avatar';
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
  type IconName,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { toMessage } from '@/lib/errors';
import { syncListReminders } from '@/lib/list-reminders';
import { formatDateTime, formatDue, formatPrice, isOverdue, isWebUrl, reminderLabel } from '@/lib/lists';
import { useSpace } from '@/lib/space-context';
import {
  categoryLabel,
  fetchWish,
  mapOpenUrl,
  mapQuery,
  subscribeToWishes,
  updateWish,
  useCoverUrls,
  WishCategories,
  type Wish,
} from '@/lib/wishes';

/** やりたいことの詳細 */
export default function WishScreen() {
  const { wishId } = useLocalSearchParams<{ wishId: string }>();
  const { spaceId, memberName } = useSpace();
  const [wish, setWish] = useState<Wish | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = useCoverUrls([wish?.cover_path]);

  const load = useCallback(async () => {
    try {
      setWish(await fetchWish(wishId));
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
  const coverUrl = wish.cover_path ? urls[wish.cover_path] : undefined;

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

      {/* 表紙 */}
      <View style={styles.hero}>
        <WishCover wish={wish} url={coverUrl} iconSize={56} />
      </View>

      <View style={styles.headline}>
        <View style={styles.chips}>
          <Chip icon={category.icon} label={categoryLabel(wish)} selected />
          {wish.done && <Chip icon="checkmark-circle-outline" label="完了" />}
        </View>
        <AppText variant="display">{wish.title}</AppText>
      </View>

      <Button
        title={wish.done ? '未完了に戻す' : '完了にする'}
        icon={wish.done ? 'arrow-undo-outline' : 'checkmark-circle-outline'}
        variant={wish.done ? 'ghost' : 'primary'}
        onPress={toggleDone}
        loading={busy}
      />
      <ErrorText message={error} />

      {facts.length > 0 && (
        <Card style={styles.facts}>
          {facts.map((f) => (
            <View key={f.label} style={styles.fact}>
              <Icon name={f.icon} size={18} color={f.warn ? 'danger' : 'primary'} />
              <AppText variant="label" color="textSecondary" style={styles.factLabel}>
                {f.label}
              </AppText>
              <AppText color={f.warn ? 'danger' : 'text'} style={styles.flex}>
                {f.value}
              </AppText>
            </View>
          ))}
        </Card>
      )}

      {query !== '' && (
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
      )}

      {isWebUrl(wish.url) && (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(wish.url.trim())}>
          <Card style={styles.link}>
            <Icon name="link-outline" size={18} color="primary" />
            <AppText color="primary" numberOfLines={1} style={styles.flex}>
              {wish.url}
            </AppText>
            <Icon name="open-outline" size={16} color="primary" />
          </Card>
        </Pressable>
      )}

      {wish.note !== '' && (
        <Card style={styles.section}>
          <SectionTitle icon="document-text-outline" title="くわしく" />
          <AppText>{wish.note}</AppText>
        </Card>
      )}

      <View style={styles.history}>
        <View style={styles.historyLine}>
          <MemberAvatar userId={wish.created_by} name={memberName(wish.created_by) || '?'} size={22} />
          <AppText variant="small" color="textSecondary">
            {memberName(wish.created_by)}が追加・{formatDateTime(wish.created_at)}
          </AppText>
        </View>
        {wish.done && wish.done_at && (
          <View style={styles.historyLine}>
            <Icon name="checkmark-circle-outline" size={20} color="primary" />
            <AppText variant="small" color="textSecondary">
              {wish.done_by ? `${memberName(wish.done_by)}が完了` : '完了'}・{formatDateTime(wish.done_at)}
            </AppText>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 16 / 9, borderRadius: Radius.large, overflow: 'hidden' },
  headline: { gap: Spacing.two },
  chips: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  facts: { gap: Spacing.three - 4 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  factLabel: { width: 40 },
  flex: { flex: 1 },
  section: { gap: Spacing.three - 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  history: { gap: Spacing.two, paddingHorizontal: Spacing.one },
  historyLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
