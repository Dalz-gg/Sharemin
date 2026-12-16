import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PhotoGrid } from '@/components/photo-grid';
import { AppText, Button, Card, Chip, Icon, Screen, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchRecentPhotos, subscribeToSpaceAlbums, type Photo } from '@/lib/albums';
import { useUserId } from '@/lib/auth';
import {
  daysUntil,
  EventKinds,
  fetchUpcoming,
  formatDay,
  formatDaysUntil,
  formatTimeRange,
  formatYears,
  subscribeToSpaceEvents,
  type Occurrence,
} from '@/lib/events';
import { useSpace } from '@/lib/space-context';

/** スペースのホーム（近い予定・新しい写真・メンバー・招待） */
export default function SpaceHomeTab() {
  const userId = useUserId();
  const { spaceId, space, members, reloadMembers } = useSpace();

  useFocusEffect(
    useCallback(() => {
      reloadMembers();
    }, [reloadMembers]),
  );

  const openSettings = () => router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } });

  return (
    <Screen>
      <View style={styles.hero}>
        <AppText variant="small" color="textSecondary">
          ようこそ
        </AppText>
        <AppText variant="display">{space?.name}</AppText>
      </View>

      <UpcomingCard spaceId={spaceId} />

      <AlbumCard spaceId={spaceId} />

      <Card style={styles.card}>
        <SectionTitle icon="people-outline" title={`メンバー ${members.length}人`} />
        <View style={styles.members}>
          {members.map((member) => (
            <Chip
              key={member.user_id}
              icon={member.role === 'owner' ? 'ribbon-outline' : 'person-outline'}
              label={`${member.profile?.display_name || '名前なし'}${member.user_id === userId ? '（自分）' : ''}`}
              selected={member.user_id === userId}
            />
          ))}
        </View>
      </Card>

      {members.length <= 1 && (
        <Card style={styles.card}>
          <SectionTitle
            icon="paper-plane-outline"
            title={space?.kind === 'pair' ? '相手を招待しよう' : '友達を招待しよう'}
          />
          <AppText color="textSecondary">
            {space?.kind === 'pair'
              ? '招待コードを作って相手に送ると、2 人のスペースが始められます。'
              : '招待コードを作って友達に送ると、このスペースに参加してもらえます。'}
          </AppText>
          <Button title="招待コードを作る" onPress={openSettings} />
        </Card>
      )}
    </Screen>
  );
}

/** 近い予定・記念日（3 件まで。「あと◯日」つき） */
function UpcomingCard({ spaceId }: { spaceId: string }) {
  const theme = useTheme();
  const [items, setItems] = useState<Occurrence[] | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchUpcoming(spaceId, 3));
    } catch {
      // ホームでは予定が読めなくても他の表示を優先する（カレンダーのタブでエラーを出す）
      setItems([]);
    }
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => subscribeToSpaceEvents(spaceId, load), [spaceId, load]);

  const openCalendar = () => router.push({ pathname: '/space/[spaceId]/calendar', params: { spaceId } });

  return (
    <Card style={styles.card}>
      <SectionTitle
        icon="calendar-outline"
        title="近い予定・記念日"
        right={
          <Pressable accessibilityRole="link" onPress={openCalendar} hitSlop={8} style={styles.more}>
            <AppText variant="label" color="primary">
              カレンダー
            </AppText>
            <Icon name="chevron-forward" size={14} color="primary" />
          </Pressable>
        }
      />
      {items?.length === 0 && (
        <AppText color="textSecondary">予定や誕生日・記念日を登録すると、ここに「あと◯日」が出ます。</AppText>
      )}
      {items?.map((o) => {
        const days = daysUntil(o.start);
        const soon = days <= 7;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: '/space/[spaceId]/event-form', params: { spaceId, eventId: o.event.id } })
            }
            style={({ pressed }) => [styles.upcoming, pressed && { opacity: 0.6 }]}>
            <Icon name={EventKinds[o.event.kind].icon} size={18} color="primary" />
            <View style={styles.upcomingBody}>
              <AppText variant="heading" numberOfLines={1}>
                {o.event.title}
              </AppText>
              <AppText variant="small" color="textSecondary" numberOfLines={1}>
                {[formatDay(o.start), formatTimeRange(o), formatYears(o)].filter(Boolean).join('・')}
              </AppText>
            </View>
            <View style={[styles.days, { backgroundColor: soon ? theme.primarySoft : theme.surfaceMuted }]}>
              <AppText variant="label" color={soon ? 'primary' : 'textSecondary'}>
                {formatDaysUntil(days)}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </Card>
  );
}

/** 新しい写真（6 枚まで）とアルバムへの入り口 */
function AlbumCard({ spaceId }: { spaceId: string }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);

  const load = useCallback(async () => {
    try {
      setPhotos(await fetchRecentPhotos(spaceId, 6));
    } catch {
      // ホームでは写真が読めなくても他の表示を優先する（アルバムの画面でエラーを出す）
      setPhotos([]);
    }
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => subscribeToSpaceAlbums(spaceId, load), [spaceId, load]);

  const openAlbums = () => router.push({ pathname: '/space/[spaceId]/albums', params: { spaceId } });

  return (
    <Card style={styles.card}>
      <SectionTitle
        icon="images-outline"
        title="アルバム"
        right={
          <Pressable accessibilityRole="link" onPress={openAlbums} hitSlop={8} style={styles.more}>
            <AppText variant="label" color="primary">
              すべて見る
            </AppText>
            <Icon name="chevron-forward" size={14} color="primary" />
          </Pressable>
        }
      />
      {photos?.length === 0 ? (
        <>
          <AppText color="textSecondary">旅行やイベントの写真を、アルバムにまとめてみんなで共有できます。</AppText>
          <Button title="アルバムを見る" icon="images-outline" variant="secondary" onPress={openAlbums} />
        </>
      ) : (
        photos && (
          <PhotoGrid
            photos={photos}
            max={6}
            onPress={(photo) =>
              router.push({ pathname: '/space/[spaceId]/photo/[photoId]', params: { spaceId, photoId: photo.id } })
            }
          />
        )
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.half, paddingTop: Spacing.two },
  card: { gap: Spacing.three },
  members: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  upcoming: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  upcomingBody: { flex: 1 },
  days: { paddingHorizontal: Spacing.two + 2, paddingVertical: Spacing.one, borderRadius: Radius.pill },
});
