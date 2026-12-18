import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTabBarInset } from '@/components/glass-tab-bar';
import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { StoredImage } from '@/components/photo-grid';
import { MemberAvatar } from '@/components/member-avatar';
import {
  AppText,
  Button,
  Card,
  Highlight,
  Icon,
  IconBadge,
  Screen,
  SectionTitle,
  Stamp,
  Tape,
  type IconName,
} from '@/components/ui';
import { Radius, softShadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchRecentPhotos, subscribeToSpaceAlbums, usePhotoUrls, type Photo } from '@/lib/albums';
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
  // 中身は浮いたタブバーの下まで流し、最後だけ隠れないよう空ける
  const tabInset = useTabBarInset();

  return (
    <Screen bottomInset={tabInset}>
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

/** 日付・あいさつ・メンバーの顔ぶれ（マスキングテープを貼った紙の札） */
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
  const weekday = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][now.getDay()];
  const hour = now.getHours();
  const hello = hour < 5 ? 'こんばんは' : hour < 11 ? 'おはよう' : hour < 18 ? 'こんにちは' : 'こんばんは';
  const shown = members.slice(0, 5);
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <Card style={styles.greeting}>
      <Tape />
      <View style={styles.metaRow}>
        <AppText variant="meta" color="textSecondary">
          {now.getFullYear()}.{pad(now.getMonth() + 1)}.{pad(now.getDate())}
        </AppText>
        <AppText variant="meta" color="textSecondary">
          {weekday}
        </AppText>
      </View>
      <AppText variant="display">
        {hello}、{'\n'}
        <Highlight>{name}さん。</Highlight>
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`メンバー ${members.length}人。スペース設定を開く`}
        onPress={onPressMembers}
        hitSlop={6}
        style={({ pressed }) => [styles.memberRow, { borderTopColor: theme.border }, pressed && { opacity: 0.7 }]}>
        <View style={styles.avatars}>
          {shown.map((m, i) => (
            <PopIn key={m.id} delay={150 + i * 60}>
              <MemberAvatar userId={m.id} name={m.name} size={28} />
            </PopIn>
          ))}
        </View>
        <AppText variant="small" color="textSecondary" style={styles.flex}>
          {kindLabel}・{members.length}人
        </AppText>
        <Icon name="chevron-forward" size={14} color="textTertiary" />
      </Pressable>
    </Card>
  );
}

/** よく使う操作への近道（番号つきの 4 つの枠） */
function Shortcuts({ spaceId }: { spaceId: string }) {
  const theme = useTheme();
  const items: { icon: IconName; label: string; onPress: () => void }[] = [
    {
      icon: 'add-outline',
      label: '予定を追加',
      onPress: () => router.push({ pathname: '/space/[spaceId]/event-form', params: { spaceId } }),
    },
    {
      icon: 'list-outline',
      label: 'リスト',
      onPress: () => router.push({ pathname: '/space/[spaceId]/lists', params: { spaceId } }),
    },
    {
      icon: 'create-outline',
      label: 'ノート',
      onPress: () => router.push({ pathname: '/space/[spaceId]/notes', params: { spaceId } }),
    },
    {
      icon: 'images-outline',
      label: 'アルバム',
      onPress: () => router.push({ pathname: '/space/[spaceId]/albums', params: { spaceId } }),
    },
  ];
  return (
    <View style={[styles.shortcuts, { borderColor: theme.border, backgroundColor: theme.surface }, softShadow(theme.shadow)]}>
      {items.map((item, i) => (
        <PressableScale
          key={item.label}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          onPress={item.onPress}
          scaleTo={0.94}
          style={[styles.shortcut, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.border }]}>
          <View style={styles.shortcutTop}>
            <AppText variant="meta" color="primary">
              {String(i + 1).padStart(2, '0')}
            </AppText>
            <Icon name={item.icon} size={16} color="textSecondary" />
          </View>
          <AppText variant="label" numberOfLines={1}>
            {item.label}
          </AppText>
        </PressableScale>
      ))}
    </View>
  );
}

/** 見出しの右に置く「もっと見る」 */
function More({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8} style={styles.more}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <Icon name="arrow-forward" size={14} color="textSecondary" />
    </Pressable>
  );
}

const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** 近い予定・記念日（3 件まで。今日はハンコ、ほかは「あと◯日」） */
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
    <View style={styles.section}>
      <SectionTitle title="近い予定" right={<More label="カレンダー" onPress={openCalendar} />} />
      {items?.length === 0 && (
        <AppText color="textSecondary" style={styles.emptyText}>
          予定や誕生日・記念日を登録すると、ここに「あと◯日」が出ます。
        </AppText>
      )}
      {items?.map((o, i) => {
        const days = daysUntil(o.start);
        return (
          <PressableScale
            key={o.key}
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: '/space/[spaceId]/event-form', params: { spaceId, eventId: o.event.id } })
            }
            scaleTo={0.98}
            style={[styles.upcoming, i < items.length - 1 && { borderBottomColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
            <View style={styles.date}>
              <AppText variant="title" style={styles.dateNumber}>
                {o.start.getDate()}
              </AppText>
              <AppText variant="meta" color="textSecondary">
                {WEEK[o.start.getDay()]}
              </AppText>
            </View>
            <View style={styles.upcomingBody}>
              <View style={styles.upcomingTitle}>
                <Icon name={EventKinds[o.event.kind].icon} size={14} color="textSecondary" />
                <AppText variant="heading" numberOfLines={1} style={styles.flex}>
                  {o.event.title}
                </AppText>
              </View>
              <AppText variant="small" color="textSecondary" numberOfLines={1}>
                {[formatDay(o.start), formatTimeRange(o), formatYears(o)].filter(Boolean).join('・')}
              </AppText>
            </View>
            {days === 0 ? (
              <Stamp label="今日" />
            ) : (
              <AppText variant="label" color={days <= 7 ? 'text' : 'textSecondary'}>
                {formatDaysUntil(days)}
              </AppText>
            )}
          </PressableScale>
        );
      })}
    </View>
  );
}

const TILTS = ['-1.2deg', '0.8deg', '-0.6deg'];

/** 新しい写真（3 枚。少し傾けて置いた写真のように） */
function AlbumCard({ spaceId }: { spaceId: string }) {
  const theme = useTheme();
  const [photos, setPhotos] = useState<Photo[] | null>(null);

  const load = useCallback(async () => {
    try {
      setPhotos(await fetchRecentPhotos(spaceId, 3));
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
  const urls = usePhotoUrls((photos ?? []).map((p) => p.thumb_path));

  const openAlbums = () => router.push({ pathname: '/space/[spaceId]/albums', params: { spaceId } });

  return (
    <View style={styles.section}>
      <SectionTitle title="アルバム" right={<More label="すべて見る" onPress={openAlbums} />} />
      {photos?.length === 0 ? (
        <>
          <AppText color="textSecondary" style={styles.emptyText}>
            旅行やイベントの写真を、アルバムにまとめてみんなで共有できます。
          </AppText>
          <Button title="アルバムを見る" icon="images-outline" variant="secondary" onPress={openAlbums} />
        </>
      ) : (
        <View style={styles.polaroids}>
          {photos?.map((photo, i) => (
            <PressableScale
              key={photo.id}
              accessibilityRole="button"
              accessibilityLabel={photo.caption || '写真'}
              onPress={() =>
                router.push({ pathname: '/space/[spaceId]/photo/[photoId]', params: { spaceId, photoId: photo.id } })
              }
              scaleTo={0.95}
              style={[
                styles.polaroid,
                { backgroundColor: theme.surface, borderColor: theme.border, transform: [{ rotate: TILTS[i % 3] }] },
                softShadow(theme.shadow),
              ]}>
              <StoredImage path={photo.thumb_path} url={urls[photo.thumb_path]} style={styles.polaroidImage} label={photo.caption} />
              <AppText variant="small" numberOfLines={1} style={styles.polaroidCaption}>
                {photo.caption || ' '}
              </AppText>
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  greeting: { gap: Spacing.two, paddingTop: Spacing.four - 4 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.one,
    paddingTop: Spacing.two + 4,
    borderTopWidth: 1,
    borderStyle: 'dashed',
  },
  avatars: { flexDirection: 'row', gap: 4 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  inviteBody: { flex: 1, gap: Spacing.half },
  shortcuts: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
  },
  shortcut: { flex: 1, paddingHorizontal: Spacing.two + 2, paddingVertical: Spacing.two + 2, gap: Spacing.three },
  shortcutTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { gap: Spacing.one },
  emptyText: { paddingVertical: Spacing.two },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  upcoming: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two + 4 },
  date: { width: 44, alignItems: 'center' },
  dateNumber: { fontSize: 26, lineHeight: 30 },
  upcomingBody: { flex: 1, gap: 2 },
  upcomingTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  polaroids: { flexDirection: 'row', gap: Spacing.three, paddingTop: Spacing.three },
  polaroid: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.small, padding: 4, paddingBottom: 6, gap: 4 },
  polaroidImage: { width: '100%', aspectRatio: 1, borderRadius: 3 },
  polaroidCaption: { fontSize: 11, lineHeight: 15 },
});
