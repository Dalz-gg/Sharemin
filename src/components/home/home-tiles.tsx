import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { NotePageView } from '@/components/documents/note-page';
import { PressableScale } from '@/components/motion';
import { StoredImage } from '@/components/photo-grid';
import { AppText, Icon, type IconName } from '@/components/ui';
import { mix, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchRecentPhotos, subscribeToSpaceAlbums, usePhotoUrls, type Photo } from '@/lib/albums';
import {
  documentHeadline,
  fetchDocuments,
  firstLine,
  formatUpdated,
  subscribeToSpaceDocuments,
  type Document,
} from '@/lib/documents';
import {
  addDays,
  daysUntil,
  EventKinds,
  fetchUpcoming,
  formatDay,
  formatDaysUntil,
  formatTimeRange,
  formatYears,
  startOfDay,
  subscribeToSpaceEvents,
  type Occurrence,
} from '@/lib/events';
import { fetchFeedEvents } from '@/lib/calendar-feeds';
import { resolveCalendarColor, useCalendarSettings, type CalendarColorKey } from '@/lib/calendar-settings';
import { fetchDeviceEvents, type DeviceEvent } from '@/lib/device-calendar';
import { openEventDetail, openExternalDetail } from '@/lib/entry-detail';
import type { HomeTileId } from '@/lib/home-tiles';
import { pagePhotoPaths, readNoteContent, textPage } from '@/lib/note-design';
import { fetchConversations, type ConversationSummary } from '@/lib/talk';
import {
  fetchSpaceWishRatings,
  fetchWishes,
  formatRatingAverage,
  subscribeToWishes,
  summarizeWishRatings,
  type Wish,
} from '@/lib/wishes';

// ---------------------------------------------------------------------
// ホームのタイルに出すデータ（まとめて読み、タイルに配る）
// ---------------------------------------------------------------------
export type HomeData = {
  upcoming: Occurrence[] | null;
  /** 照会カレンダー（iCloud など）と端末のカレンダーの、今日から 8 日分の予定（自分にだけ見える） */
  external: DeviceEvent[] | null;
  photos: Photo[] | null;
  conversations: ConversationSummary[] | null;
  /** 今日の自分の日記（まだ書いていなければ null。読み込み中は undefined） */
  /** 未完了のやりたいこと（やりたい度の平均が高い順。評価が無ければ新しい順） */
  wishes: WishWithRating[] | null;
  /** いちばん最近更新されたメモ（無ければ null。読み込み中は undefined） */
  memo: Document | null | undefined;
  /** いちばん新しく更新されたノート */
  note: Document | null | undefined;
};

export type WishWithRating = { wish: Wish; average: number | null; count: number };

/** ホームでは、読めなかったものは「空」として扱い、ほかのタイルの表示を優先する（エラーは各タブで出す） */
export function useHomeData(spaceId: string, userId: string | null): HomeData {
  const [upcoming, setUpcoming] = useState<Occurrence[] | null>(null);
  const [external, setExternal] = useState<DeviceEvent[] | null>(null);
  const calendarSettings = useCalendarSettings();
  const showDevice = calendarSettings.showDeviceEvents;
  const deviceIds = calendarSettings.deviceCalendarIds;
  const themeColor = useTheme().primary;
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [wishes, setWishes] = useState<WishWithRating[] | null>(null);
  const [memo, setMemo] = useState<Document | null | undefined>(undefined);
  const [note, setNote] = useState<Document | null | undefined>(undefined);

  const loadEvents = useCallback(() => {
    fetchUpcoming(spaceId, 30).then(setUpcoming, () => setUpcoming([]));
  }, [spaceId]);
  const loadExternal = useCallback(() => {
    const from = startOfDay(new Date());
    const to = addDays(from, 8);
    Promise.all([
      fetchFeedEvents(from, to, (feed) => resolveCalendarColor((feed.color ?? 'theme') as CalendarColorKey, themeColor)).then((r) => r.events, () => [] as DeviceEvent[]),
      showDevice ? fetchDeviceEvents(deviceIds, from, to).catch(() => [] as DeviceEvent[]) : Promise.resolve([]),
    ]).then(([feeds, device]) => setExternal([...feeds, ...device]));
  }, [showDevice, deviceIds, themeColor]);
  const loadPhotos = useCallback(() => {
    fetchRecentPhotos(spaceId, 5).then(setPhotos, () => setPhotos([]));
  }, [spaceId]);
  const loadWishes = useCallback(() => {
    // 評価の表がまだ無い（0014 未実行）ときは、評価なしとして新しい順に出す
    Promise.all([fetchWishes(spaceId), fetchSpaceWishRatings(spaceId).catch(() => [])]).then(
      ([list, ratings]) => {
        const summary = summarizeWishRatings(ratings);
        const open = list
          .filter((w) => !w.done)
          .map((wish) => ({
            wish,
            average: summary[wish.id]?.average ?? null,
            count: summary[wish.id]?.count ?? 0,
          }))
          .sort((a, b) => {
            if (a.average == null && b.average == null) return 0; // 新しい順のまま
            if (a.average == null) return 1;
            if (b.average == null) return -1;
            return b.average - a.average || b.count - a.count;
          });
        setWishes(open);
      },
      () => setWishes([]),
    );
  }, [spaceId]);
  const loadMemo = useCallback(() => {
    fetchDocuments(spaceId, 'memo').then(
      (list) => setMemo([...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null),
      () => setMemo(null),
    );
    fetchDocuments(spaceId, 'note').then(
      (list) => setNote([...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null),
      () => setNote(null),
    );
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      loadEvents();
      loadExternal();
      loadPhotos();
      loadWishes();
      loadMemo();
      fetchConversations(spaceId).then(setConversations, () => setConversations([]));
    }, [spaceId, loadEvents, loadExternal, loadPhotos, loadWishes, loadMemo]),
  );
  useEffect(() => subscribeToSpaceEvents(spaceId, loadEvents), [spaceId, loadEvents]);
  useEffect(() => subscribeToSpaceAlbums(spaceId, loadPhotos), [spaceId, loadPhotos]);
  useEffect(() => subscribeToWishes(spaceId, loadWishes), [spaceId, loadWishes]);
  useEffect(() => subscribeToSpaceDocuments(spaceId, loadMemo), [spaceId, loadMemo]);

  return { upcoming, external, photos, conversations, wishes, memo, note };
}

// ---------------------------------------------------------------------
// タイル
// ---------------------------------------------------------------------
type TileProps = {
  spaceId: string;
  data: HomeData;
  memberName: (userId: string | null) => string;
  /** 並び替え中はタイルを押せないようにする */
  editing: boolean;
  /** 長押しで並び替え（編集）モードに入る */
  onLongPress?: () => void;
};

export function HomeTile({ id, ...props }: TileProps & { id: HomeTileId }) {
  switch (id) {
    case 'today':
      return <TodayTile {...props} />;
    case 'photo':
      return <PhotoTile {...props} />;
    case 'talk':
      return <TalkTile {...props} />;
    case 'anniversary':
      return <AnniversaryTile {...props} />;
    case 'album':
      return <AlbumTile {...props} />;
    case 'wish':
      return <WishTile {...props} />;
    case 'note':
      return <NoteTile {...props} />;
    case 'memo':
      return <MemoTile {...props} />;
    case 'countdown':
      return <CountdownTile {...props} />;
  }
}

/** タイルの土台（細い枠・角丸。影は付けない） */
function TileFrame({
  onPress,
  onLongPress,
  editing,
  label,
  style,
  children,
}: {
  onPress: () => void;
  onLongPress?: () => void;
  editing: boolean;
  label: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={onLongPress ? '長押しでホームを並び替えられます' : undefined}
      disabled={editing}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      scaleTo={0.97}
      style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }, style]}>
      {children}
    </PressableScale>
  );
}

/** タイル左上の小さな見出し（アイコン＋英字のラベル） */
function TileHead({ icon, label, right, onPrimary }: { icon: IconName; label: string; right?: ReactNode; onPrimary?: boolean }) {
  return (
    <View style={styles.head}>
      <Icon name={icon} size={14} color={onPrimary ? 'onPrimary' : 'textSecondary'} />
      <AppText variant="meta" color={onPrimary ? 'onPrimary' : 'textSecondary'} style={styles.flex} numberOfLines={1}>
        {label}
      </AppText>
      {right}
    </View>
  );
}

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

/** 今日の予定のタイルに並べる 1 件（スペースの予定と、自分のカレンダーの予定をそろえた形） */
type DayItem = {
  key: string;
  title: string;
  start: Date;
  end: Date | null;
  allDay: boolean;
  /** 2 行目（時刻・場所など。今日でないときは頭に日付を付ける） */
  detail: string;
  open: () => void;
};

function timeText(start: Date, end: Date | null, allDay: boolean): string {
  if (allDay) return '終日';
  const hm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return end && end > start ? `${hm(start)}〜${hm(end)}` : hm(start);
}

function useDayItems(spaceId: string, data: HomeData) {
  const space: DayItem[] = (data.upcoming ?? []).map((o) => ({
    key: `e:${o.key}`,
    title: o.event.title,
    start: o.start,
    end: o.end,
    allDay: o.event.all_day,
    detail: [formatTimeRange(o), formatYears(o), o.event.location].filter(Boolean).join('・'),
    open: () => openEventDetail(spaceId, o),
  }));
  // 記念日は「次の予定」には出さない（今日のものだけ出す）
  const anniversaryKeys = new Set(
    (data.upcoming ?? []).filter((o) => o.event.kind === 'anniversary').map((o) => `e:${o.key}`),
  );
  const now = Date.now();
  const mine: DayItem[] = (data.external ?? [])
    // 時刻つきで、もう終わったものは出さない
    .filter((e) => e.allDay || e.end.getTime() >= now)
    .map((e) => ({
      key: `x:${e.id}`,
      title: e.title,
      start: e.start,
      end: e.end,
      allDay: e.allDay,
      detail: [timeText(e.start, e.end, e.allDay), e.location, e.calendarTitle].filter(Boolean).join('・'),
      open: () => openExternalDetail(spaceId, e),
    }));

  const all = [...space, ...mine];
  const todayStart = startOfDay(new Date());
  const tomorrow = addDays(todayStart, 1);
  // 今日に入るもの（何日かにまたがって今日を含むものも）
  const today = all
    .filter((i) => i.start < tomorrow && (i.end && i.end > i.start ? i.end > todayStart : i.start >= todayStart))
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
  const next = all
    .filter((i) => !anniversaryKeys.has(i.key) && i.start >= tomorrow && daysUntil(i.start) <= 7)
    .sort((a, b) => a.start.getTime() - b.start.getTime())[0];
  return { today, next, loaded: data.upcoming !== null };
}

/** 横長・アクセントカラー：今日の予定（なければ 7 日以内の次の予定） */
function TodayTile({ spaceId, data, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const { today, next, loaded } = useDayItems(spaceId, data);
  const main = today[0] ?? next;
  const isToday = today.length > 0;

  const open = () => (main ? main.open() : router.push({ pathname: '/space/[spaceId]/calendar', params: { spaceId } }));

  return (
    <TileFrame
      onPress={open}
      editing={editing}
      onLongPress={onLongPress}
      label={main ? `予定 ${main.title}` : 'カレンダーを開く'}
      style={[styles.today, { backgroundColor: theme.primary, borderColor: 'transparent' }]}>
      <View style={styles.flex}>
        <TileHead
          icon="calendar-clear-outline"
          label={isToday ? `TODAY${today.length > 1 ? `・${today.length}件` : ''}` : main ? 'NEXT' : 'TODAY'}
          onPrimary
        />
        {main ? (
          <View style={styles.todayBody}>
            <AppText variant="title" color="onPrimary" numberOfLines={1}>
              {main.title}
            </AppText>
            <AppText variant="small" color="onPrimary" numberOfLines={1} style={styles.soft}>
              {[isToday ? '' : formatDay(main.start), main.detail].filter(Boolean).join('・')}
            </AppText>
            {/* 今日の 2 件目以降（2 件まで） */}
            {today.slice(1, 3).map((item) => (
              <AppText key={item.key} variant="small" color="onPrimary" numberOfLines={1} style={styles.soft}>
                {`・${item.allDay ? '' : `${timeText(item.start, null, false)} `}${item.title}`}
              </AppText>
            ))}
            {today.length > 3 && (
              <AppText variant="small" color="onPrimary" style={styles.soft}>
                {`ほか ${today.length - 3} 件`}
              </AppText>
            )}
          </View>
        ) : (
          <View style={styles.todayBody}>
            <AppText variant="heading" color="onPrimary">
              {loaded ? '今日の予定はありません' : ' '}
            </AppText>
            <AppText variant="small" color="onPrimary" style={styles.soft}>
              {loaded ? 'タップしてカレンダーへ' : ' '}
            </AppText>
          </View>
        )}
      </View>
      {main && (
        <View style={styles.todayDate}>
          {isToday ? (
            <AppText variant="display" color="onPrimary">
              今日
            </AppText>
          ) : (
            <>
              <AppText variant="display" color="onPrimary" style={styles.todayNumber}>
                {main.start.getDate()}
              </AppText>
              <AppText variant="meta" color="onPrimary" style={styles.soft}>
                {WEEK[main.start.getDay()]}・{formatDaysUntil(daysUntil(main.start))}
              </AppText>
            </>
          )}
        </View>
      )}
    </TileFrame>
  );
}

/** 正方形：いちばん新しい写真（写真を全面に、下に説明） */
function PhotoTile({ spaceId, data, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const photo = data.photos?.[0];
  const urls = usePhotoUrls(photo ? [photo.thumb_path] : []);

  if (!photo) {
    return (
      <TileFrame
        onPress={() => router.navigate({ pathname: '/space/[spaceId]/album', params: { spaceId } })}
        editing={editing}
      onLongPress={onLongPress}
        label="アルバムを開く"
        style={styles.square}>
        <TileHead icon="image-outline" label="PHOTO" />
        <View style={styles.squareBottom}>
          <AppText variant="heading">{data.photos ? 'まだ写真がありません' : ' '}</AppText>
          <AppText variant="small" color="textSecondary">
            アルバムに追加しよう
          </AppText>
        </View>
      </TileFrame>
    );
  }

  return (
    <TileFrame
      onPress={() => router.push({ pathname: '/space/[spaceId]/photo/[photoId]', params: { spaceId, photoId: photo.id } })}
      editing={editing}
      onLongPress={onLongPress}
      label={photo.caption || '新しい写真'}
      style={[styles.square, styles.noPad]}>
      <StoredImage path={photo.thumb_path} url={urls[photo.thumb_path]} style={StyleSheet.absoluteFill} label={photo.caption} />
      <View style={[styles.scrim, { backgroundColor: theme.text + '73' }]}>
        <AppText variant="meta" style={[styles.onImage, styles.soft]}>
          NEW PHOTO
        </AppText>
        {!!photo.caption && (
          <AppText variant="label" numberOfLines={1} style={styles.onImage}>
            {photo.caption}
          </AppText>
        )}
      </View>
    </TileFrame>
  );
}

/** 正方形：トーク（未読の数と、いちばん新しいメッセージ） */
function TalkTile({ spaceId, data, memberName, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const list = data.conversations ?? [];
  const unread = list.reduce((sum, c) => sum + (c.unread_count ?? 0), 0);
  // React Compiler が覚えておくので、ここでは useMemo は使わない
  const latest = list
    .filter((c) => c.last_created_at)
    .sort((a, b) => (b.last_created_at ?? '').localeCompare(a.last_created_at ?? ''))[0];
  const body = !latest
    ? null
    : latest.last_deleted
      ? '（取り消されたメッセージ）'
      : latest.last_has_image && !latest.last_body
        ? '写真を送りました'
        : latest.last_body;

  const open = () =>
    latest
      ? router.push({
          pathname: '/space/[spaceId]/chat/[conversationId]',
          params: { spaceId, conversationId: latest.conversation_id },
        })
      : router.push({ pathname: '/space/[spaceId]/talk', params: { spaceId } });

  return (
    <TileFrame onPress={open} editing={editing} onLongPress={onLongPress} label={`トーク${unread ? ` 未読${unread}件` : ''}`} style={styles.square}>
      <TileHead
        icon="chatbubble-outline"
        label="TALK"
        right={
          unread > 0 ? (
            <View style={[styles.badge, { backgroundColor: theme.primary }]}>
              <AppText variant="meta" color="onPrimary" style={styles.badgeText}>
                {unread > 99 ? '99+' : unread}
              </AppText>
            </View>
          ) : null
        }
      />
      <View style={styles.squareBottom}>
        {latest ? (
          <>
            <AppText variant="small" color="textSecondary" numberOfLines={1}>
              {memberName(latest.last_sender_id)}
            </AppText>
            <View style={[styles.bubble, { backgroundColor: theme.primarySoft }]}>
              <AppText variant="small" numberOfLines={2}>
                {body}
              </AppText>
            </View>
          </>
        ) : (
          <>
            <AppText variant="heading">{data.conversations ? 'トークを始めよう' : ' '}</AppText>
            <AppText variant="small" color="textSecondary">
              メンバーと話せます
            </AppText>
          </>
        )}
      </View>
    </TileFrame>
  );
}

/** 正方形：30 日以内の記念日・誕生日だけ（遠い先のものは出さない） */
function AnniversaryTile({ spaceId, data, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const item = data.upcoming?.find((o) => o.event.kind === 'anniversary' && daysUntil(o.start) <= 30);
  const days = item ? daysUntil(item.start) : 0;

  const open = () =>
    item
      ? openEventDetail(spaceId, item)
      : router.push({ pathname: '/space/[spaceId]/calendar', params: { spaceId } });

  return (
    <TileFrame onPress={open} editing={editing} onLongPress={onLongPress} label={item ? `記念日 ${item.event.title}` : '記念日'}
      style={[styles.square, { backgroundColor: mix(theme.surface, theme.marker, 0.5) }]}>
      <TileHead icon={EventKinds.anniversary.icon} label="ANNIVERSARY" />
      <View style={styles.squareBottom}>
        {item ? (
          <>
            <View style={styles.daysRow}>
              <AppText variant="display" color="primary">
                {days === 0 ? '今日' : days}
              </AppText>
              {days > 0 && (
                <AppText variant="label" color="primary">
                  日後
                </AppText>
              )}
            </View>
            <AppText variant="label" numberOfLines={1}>
              {item.event.title}
            </AppText>
            <AppText variant="small" color="textSecondary" numberOfLines={1}>
              {[formatDay(item.start), formatYears(item)].filter(Boolean).join('・')}
            </AppText>
          </>
        ) : (
          <>
            <AppText variant="heading">{data.upcoming ? '近い記念日はなし' : ' '}</AppText>
            <AppText variant="small" color="textSecondary">
              30日以内のものが出ます
            </AppText>
          </>
        )}
      </View>
    </TileFrame>
  );
}

/** 横長：アルバムの新しい写真（4 枚まで並べる） */
function AlbumTile({ spaceId, data, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const photos = (data.photos ?? []).slice(0, 4);
  const urls = usePhotoUrls(photos.map((p) => p.thumb_path));
  const openAlbums = () => router.navigate({ pathname: '/space/[spaceId]/album', params: { spaceId } });

  return (
    <TileFrame onPress={openAlbums} editing={editing} onLongPress={onLongPress} label="アルバムを開く" style={styles.album}>
      <TileHead
        icon="images-outline"
        label="ALBUM"
        right={
          <View style={styles.more}>
            <AppText variant="small" color="textSecondary">
              すべて見る
            </AppText>
            <Icon name="chevron-forward" size={14} color="textTertiary" />
          </View>
        }
      />
      {data.photos?.length === 0 ? (
        <AppText variant="small" color="textSecondary">
          旅行やイベントの写真を、アルバムにまとめてみんなで共有できます。
        </AppText>
      ) : (
        <View style={styles.strip}>
          {[0, 1, 2, 3].map((i) => {
            const photo = photos[i];
            if (!photo) return <View key={i} style={[styles.thumb, { backgroundColor: theme.primarySoft }]} />;
            return (
              <Pressable
                key={photo.id}
                accessibilityRole="button"
                accessibilityLabel={photo.caption || '写真'}
                disabled={editing}
                onLongPress={onLongPress}
                delayLongPress={350}
                onPress={() =>
                  router.push({ pathname: '/space/[spaceId]/photo/[photoId]', params: { spaceId, photoId: photo.id } })
                }
                style={styles.thumb}>
                <StoredImage path={photo.thumb_path} url={urls[photo.thumb_path]} style={styles.thumbImage} label={photo.caption} />
              </Pressable>
            );
          })}
        </View>
      )}
    </TileFrame>
  );
}

/** 正方形（追加用）：やりたい度の平均が高い、未完了のやりたいこと上位 3 件 */
function WishTile({ spaceId, data, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const top = (data.wishes ?? []).slice(0, 3);
  return (
    <TileFrame
      onPress={() => router.push({ pathname: '/space/[spaceId]/lists', params: { spaceId } })}
      editing={editing}
      onLongPress={onLongPress}
      label="やりたいことリストを開く"
      style={[styles.square, { backgroundColor: theme.primarySoft }]}>
      <TileHead icon="star-outline" label="WISH" />
      <View style={styles.squareBottom}>
        {top.length > 0 ? (
          top.map(({ wish, average }) => (
            <View key={wish.id} style={styles.wishRow}>
              <AppText variant="label" numberOfLines={1} style={styles.flex}>
                {wish.title}
              </AppText>
              <AppText variant="meta" color={average == null ? 'textTertiary' : 'primary'}>
                {average == null ? '未評価' : `★ ${formatRatingAverage(average)}`}
              </AppText>
            </View>
          ))
        ) : (
          <>
            <AppText variant="heading">{data.wishes ? 'やりたいことを追加しよう' : ' '}</AppText>
            <AppText variant="small" color="textSecondary">
              やりたい度が高い順に出ます
            </AppText>
          </>
        )}
      </View>
    </TileFrame>
  );
}

/** 正方形（追加用）：いちばん最近更新されたメモ */
function MemoTile({ spaceId, data, memberName, editing, onLongPress }: TileProps) {
  const memo = data.memo;
  const headline = memo ? documentHeadline(memo) : '';
  const excerpt = memo ? firstLine(memo.body) : '';
  const open = () =>
    memo
      ? router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: memo.id } })
      : router.push({ pathname: '/space/[spaceId]/notes', params: { spaceId } });
  return (
    <TileFrame onPress={open} editing={editing} onLongPress={onLongPress} label={memo ? `メモ ${headline}` : 'ノートを開く'} style={styles.square}>
      <TileHead icon="document-text-outline" label="MEMO" />
      <View style={styles.squareBottom}>
        {memo ? (
          <>
            <AppText variant="label" numberOfLines={2}>
              {headline}
            </AppText>
            {!!excerpt && excerpt !== headline && (
              <AppText variant="small" color="textSecondary" numberOfLines={2}>
                {excerpt}
              </AppText>
            )}
            <AppText variant="small" color="textTertiary" numberOfLines={1}>
              {formatUpdated(memo.updated_at)}・{memberName(memo.created_by)}
            </AppText>
          </>
        ) : (
          <>
            <AppText variant="heading">{data.memo === null ? 'メモはまだありません' : ' '}</AppText>
            <AppText variant="small" color="textSecondary">
              みんなで同じメモを書けます
            </AppText>
          </>
        )}
      </View>
    </TileFrame>
  );
}

/** 正方形：いちばん新しいノート（1 ページ目を表紙のように見せる） */
function NoteTile({ spaceId, data, memberName, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const note = data.note;
  const pages = note ? readNoteContent(note.content) : [];
  const cover = pages[0] ?? (note ? textPage(firstLine(note.body) ? note.body : note.title) : null);
  const urls = usePhotoUrls(cover ? pagePhotoPaths(cover, true) : []);
  const [width, setWidth] = useState(0);
  const openList = () => router.navigate({ pathname: '/space/[spaceId]/notes', params: { spaceId } });

  if (!note || !cover) {
    return (
      <TileFrame onPress={openList} editing={editing} onLongPress={onLongPress} label="ノートを開く" style={styles.square}>
        <TileHead icon="book-outline" label="NOTE" />
        <View style={styles.squareBottom}>
          <AppText variant="heading">{data.note === null ? 'ノートはまだありません' : ' '}</AppText>
          <AppText variant="small" color="textSecondary">
            写真やシールで思い出をまとめよう
          </AppText>
        </View>
      </TileFrame>
    );
  }

  return (
    <TileFrame
      onPress={() => router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: note.id } })}
      editing={editing}
      onLongPress={onLongPress}
      label={`ノート ${note.title}`}
      style={[styles.square, styles.noPad]}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(Math.ceil(e.nativeEvent.layout.width))} pointerEvents="none">
        {width > 0 && <NotePageView page={cover} width={width} urls={urls} thumbs showEmpty={false} radius={0} />}
      </View>
      <View style={[styles.scrim, { backgroundColor: theme.text + '73' }]}>
        <AppText variant="meta" style={[styles.onImage, styles.soft]}>
          NOTE{pages.length > 1 ? `・${pages.length}P` : ''}
        </AppText>
        <AppText variant="label" numberOfLines={1} style={styles.onImage}>
          {note.title}
        </AppText>
        <AppText variant="small" numberOfLines={1} style={[styles.onImage, styles.soft]}>
          {formatUpdated(note.updated_at)}・{memberName(note.created_by)}
        </AppText>
      </View>
    </TileFrame>
  );
}

/** 正方形（追加用）：次の予定・記念日までの日数を大きく */
function CountdownTile({ spaceId, data, editing, onLongPress }: TileProps) {
  const theme = useTheme();
  const item = data.upcoming?.find((o) => daysUntil(o.start) >= 0);
  const days = item ? daysUntil(item.start) : 0;
  return (
    <TileFrame
      onPress={() => router.push({ pathname: '/space/[spaceId]/calendar', params: { spaceId } })}
      editing={editing}
      onLongPress={onLongPress}
      label={item ? `${item.event.title}まで${days === 0 ? '今日' : `あと${days}日`}` : 'カレンダーを開く'}
      style={[styles.square, { backgroundColor: mix(theme.surface, theme.primary, 0.06) }]}>
      <TileHead icon="timer-outline" label="COUNTDOWN" />
      <View style={styles.squareBottom}>
        {item ? (
          <>
            <View style={styles.daysRow}>
              {days > 0 && (
                <AppText variant="label" color="primary">
                  あと
                </AppText>
              )}
              <AppText variant="display" color="primary">
                {days === 0 ? '今日' : days}
              </AppText>
              {days > 0 && (
                <AppText variant="label" color="primary">
                  日
                </AppText>
              )}
            </View>
            <AppText variant="label" numberOfLines={1}>
              {item.event.title}
            </AppText>
            <AppText variant="small" color="textSecondary" numberOfLines={1}>
              {formatDay(item.start)}
            </AppText>
          </>
        ) : (
          <>
            <AppText variant="heading">{data.upcoming ? '次の予定はなし' : ' '}</AppText>
            <AppText variant="small" color="textSecondary">
              予定を入れると数えます
            </AppText>
          </>
        )}
      </View>
    </TileFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  soft: { opacity: 0.82 },
  tile: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  today: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.three, minHeight: 112 },
  todayBody: { gap: 2, marginTop: Spacing.three },
  todayDate: { alignItems: 'flex-end' },
  todayNumber: { fontSize: 40, lineHeight: 44 },
  square: { aspectRatio: 1, justifyContent: 'space-between' },
  squareBottom: { gap: 4 },
  noPad: { padding: 0 },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two + 4,
    gap: 2,
  },
  onImage: { color: '#FFFFFF' },
  badge: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  badgeText: { letterSpacing: 0, fontSize: 11, lineHeight: 14 },
  bubble: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
    borderRadius: Radius.bubble,
    borderBottomLeftRadius: 6,
  },
  daysRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  wishRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  write: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
  },
  album: { gap: Spacing.two + 2 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  strip: { flexDirection: 'row', gap: Spacing.two },
  thumb: { flex: 1, aspectRatio: 1, borderRadius: Radius.medium, overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
});
