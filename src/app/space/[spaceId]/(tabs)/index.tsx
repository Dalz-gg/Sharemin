import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { PhotoGrid } from '@/components/photo-grid';
import { MemberAvatar } from '@/components/member-avatar';
import { AppText, Button, Card, Icon, IconBadge, Screen, SectionTitle, type IconName } from '@/components/ui';
import { Radius, Spacing, SpaceTones } from '@/constants/theme';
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
import { SpaceKinds } from '@/lib/spaces';

/** スペースのホーム（あいさつ・ショートカット・近い予定・新しい写真） */
export default function SpaceHomeTab() {
  const userId = useUserId();
  const { spaceId, space, members, memberName, reloadMembers } = useSpace();

  useFocusEffect(
    useCallback(() => {
      reloadMembers();
    }, [reloadMembers]),
  );

  const openSettings = () => router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } });
  const isPair = space?.kind === 'pair';
  const alone = members.length <= 1;

  return (
    <Screen>
      {/* 上から順に、少しずつずれてふわっと出てくる */}
      <FadeInView index={0}>
        <GreetingCard
          name={memberName(userId)}
          kindLabel={space ? SpaceKinds[space.kind ?? 'group'].label : ''}
          members={members.map((m) => ({ id: m.user_id, name: m.profile?.display_name || '名前なし' }))}
          onPressMembers={openSettings}
        />
      </FadeInView>

      {alone && (
        <FadeInView index={1}>
          <Card style={styles.invite}>
            <IconBadge name="paper-plane-outline" size={40} />
            <View style={styles.inviteBody}>
              <AppText variant="heading">{isPair ? '相手を招待しよう' : '友達を招待しよう'}</AppText>
              <AppText variant="small" color="textSecondary">
                {isPair
                  ? '招待コードを送ると、2 人のスペースが始められます。'
                  : '招待コードを送ると、このスペースに参加してもらえます。'}
              </AppText>
            </View>
            <Button title="招待" compact onPress={openSettings} />
          </Card>
        </FadeInView>
      )}

      <FadeInView index={2}>
        <Shortcuts spaceId={spaceId} />
      </FadeInView>

      <FadeInView index={3}>
        <UpcomingCard spaceId={spaceId} />
      </FadeInView>

      <FadeInView index={4}>
        <AlbumCard spaceId={spaceId} />
      </FadeInView>
    </Screen>
  );
}

/** 日付・あいさつ・メンバーの顔ぶれ */
function GreetingCard({
  name,
  kindLabel,
  members,
  onPressMembers,
}: {
  name: string;
  kindLabel: string;
  members: { id: string; name: string }[];
  onPressMembers: () => void;
}) {
  const theme = useTheme();
  const now = new Date();
  const weekday = ['日', '月', '火', '水', '木', '金', '土'][now.getDay()];
  const hour = now.getHours();
  const hello = hour < 5 ? 'こんばんは' : hour < 11 ? 'おはよう' : hour < 18 ? 'こんにちは' : 'こんばんは';
  const shown = members.slice(0, 5);

  return (
    <View style={[styles.greeting, { backgroundColor: theme.primarySoft }]}>
      <AppText variant="label" color="primary">
        {now.getMonth() + 1}月{now.getDate()}日（{weekday}）
      </AppText>
      <AppText variant="title">
        {hello}、{name}さん
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`メンバー ${members.length}人。スペース設定を開く`}
        onPress={onPressMembers}
        hitSlop={6}
        style={({ pressed }) => [styles.memberRow, pressed && { opacity: 0.7 }]}>
        <View style={styles.avatars}>
          {shown.map((m, i) => (
            <PopIn
              key={m.id}
              delay={150 + i * 60}
              style={[styles.avatarRing, { borderColor: theme.primarySoft, marginLeft: i === 0 ? 0 : -10 }]}>
              <View style={{ backgroundColor: theme.surface, borderRadius: 999 }}>
                <MemberAvatar userId={m.id} name={m.name} size={30} />
              </View>
            </PopIn>
          ))}
        </View>
        <AppText variant="small" color="textSecondary">
          {kindLabel}・{members.length}人
        </AppText>
        <Icon name="chevron-forward" size={14} color="textTertiary" />
      </Pressable>
    </View>
  );
}

/** よく使う操作への近道（4 つ並び） */
function Shortcuts({ spaceId }: { spaceId: string }) {
  const items: { icon: IconName; label: string; tint: string; onPress: () => void }[] = [
    {
      icon: 'calendar-outline',
      label: '予定を追加',
      tint: SpaceTones[0].color,
      onPress: () => router.push({ pathname: '/space/[spaceId]/event-form', params: { spaceId } }),
    },
    {
      icon: 'list-outline',
      label: 'リスト',
      tint: SpaceTones[1].color,
      onPress: () => router.push({ pathname: '/space/[spaceId]/lists', params: { spaceId } }),
    },
    {
      icon: 'create-outline',
      label: 'ノート',
      tint: SpaceTones[2].color,
      onPress: () => router.push({ pathname: '/space/[spaceId]/notes', params: { spaceId } }),
    },
    {
      icon: 'images-outline',
      label: 'アルバム',
      tint: SpaceTones[3].color,
      onPress: () => router.push({ pathname: '/space/[spaceId]/albums', params: { spaceId } }),
    },
  ];
  return (
    <View style={styles.shortcuts}>
      {items.map((item) => (
        <PressableScale
          key={item.label}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          onPress={item.onPress}
          scaleTo={0.9}
          style={styles.shortcut}>
          <IconBadge name={item.icon} tint={item.tint} size={52} />
          <AppText variant="small" color="textSecondary" numberOfLines={1}>
            {item.label}
          </AppText>
        </PressableScale>
      ))}
    </View>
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
  card: { gap: Spacing.three },
  greeting: { borderRadius: Radius.large, padding: Spacing.three + Spacing.one, gap: Spacing.one },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  avatars: { flexDirection: 'row' },
  avatarRing: { borderWidth: 2, borderRadius: 999 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  inviteBody: { flex: 1, gap: Spacing.half },
  shortcuts: { flexDirection: 'row', justifyContent: 'space-between' },
  shortcut: { flex: 1, alignItems: 'center', gap: Spacing.one + 2 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  upcoming: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  upcomingBody: { flex: 1 },
  days: { paddingHorizontal: Spacing.two + 2, paddingVertical: Spacing.one, borderRadius: Radius.pill },
});
