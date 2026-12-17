/**
 * 日記：メンバー（縦）× 日付（横）の表に、その日の気分を並べる
 *   ・マスを押すと、日記の詳しい表示（コメントもここ）
 *   ・自分の空いたマス・右下の「＋」で日記を書く
 *   ・左下の虫めがねで日記をさがす。上のしおりでブックマークした日記
 *   ・右上のボタンで「月のカレンダー」（1 人ずつ）に切り替えられる
 *   ・相手の気分にリアクションが付くと、マスに小さな印が出る
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberAvatar } from '@/components/member-avatar';
import { MoodMark } from '@/components/mood-mark';
import { AppText, EmptyState, ErrorText, Icon, type IconName } from '@/components/ui';
import { hardShadow, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import {
  fetchDiaryBookmarks,
  fetchDiaryReactions,
  setDiaryBookmark,
  subscribeToDiaryReactions,
  type DiaryReaction,
} from '@/lib/diary';
import {
  fetchSpaceMoods,
  isMoodKey,
  Moods,
  MoodOrder,
  todayKey,
  toDateKey,
  type Document,
  type MoodKey,
} from '@/lib/documents';
import { readPreference, writePreference } from '@/lib/preferences';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

import { ReactionBadge } from './diary-reactions';
import { DiarySheet, type DiaryEntry } from './diary-sheet';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const COL = 74;
const NAME_COL = 92;
const HEAD = 64;

function monthDays(year: number, month: number): string[] {
  const count = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => toDateKey(new Date(year, month, i + 1)));
}

export function DiarySection({ docs, reload }: { docs: Document[]; reload?: () => void }) {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();
  const today = todayKey();
  const now = new Date();
  const [month, setMonth] = useState({
    y: now.getFullYear(),
    m: now.getMonth(),
  });
  const [moods, setMoods] = useState<Record<string, { mood: MoodKey; id?: string }>>({});
  const [reactions, setReactions] = useState<Record<string, DiaryReaction[]>>({});
  const [reactionKey, setReactionKey] = useState(0);
  const [view, setView] = useState<'table' | 'calendar'>(() =>
    readPreference('diaryView') === 'calendar' ? 'calendar' : 'table',
  );
  const [calMember, setCalMember] = useState<string>(userId);
  const [error, setError] = useState<string | null>(null);
  const [height, setHeight] = useState(0);
  const [entry, setEntry] = useState<DiaryEntry | null>(null);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<'month' | 'search' | 'bookmarks' | 'member' | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const days = useMemo(() => monthDays(month.y, month.m), [month]);
  const from = days[0];
  const to = days[days.length - 1];

  useEffect(() => {
    let active = true;
    fetchSpaceMoods(spaceId, from, to)
      .then((list) => {
        if (!active) return;
        setError(null);
        setMoods(Object.fromEntries(list.map((m) => [`${m.user_id}:${m.diary_date}`, { mood: m.mood, id: m.id }])));
      })
      .catch((e) => active && setError(toMessage(e)));
    return () => {
      active = false;
    };
    // 日記が変わったら（友達が書いたときも）読み直す
  }, [spaceId, from, to, docs, refreshKey]);

  useEffect(() => {
    let active = true;
    fetchDiaryBookmarks()
      .then((set) => active && setBookmarks(set))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [refreshKey]);

  // 見えている日記（公開されたもの・自分のもの）を「人:日付」で引けるように
  const docByKey = useMemo(() => new Map(docs.map((d) => [`${d.created_by}:${d.diary_date}`, d])), [docs]);

  // この月の気分へのリアクション（マスの小さな印に使う）
  const monthIds = useMemo(() => {
    const ids = new Set<string>();
    for (const v of Object.values(moods)) if (v.id) ids.add(v.id);
    for (const d of docs) if (d.diary_date && d.diary_date >= from && d.diary_date <= to) ids.add(d.id);
    return [...ids].sort().join(',');
  }, [moods, docs, from, to]);

  useEffect(() => {
    if (!monthIds) return;
    let active = true;
    fetchDiaryReactions(monthIds.split(','), false)
      .then((list) => {
        if (!active) return;
        const map: Record<string, DiaryReaction[]> = {};
        for (const r of list) (map[r.document_id] ??= []).push(r);
        setReactions(map);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [monthIds, reactionKey]);

  // ほかの人がリアクションしたら、印を更新する
  useEffect(() => subscribeToDiaryReactions(() => setReactionKey((k) => k + 1)), []);

  function docIdFor(uid: string, date: string): string | null {
    return docByKey.get(`${uid}:${date}`)?.id ?? moods[`${uid}:${date}`]?.id ?? null;
  }

  function reactionsFor(uid: string, date: string): DiaryReaction[] {
    const id = docIdFor(uid, date);
    return id ? (reactions[id] ?? []) : [];
  }

  function changeView(next: 'table' | 'calendar') {
    setView(next);
    writePreference('diaryView', next);
  }

  const people = [...members].sort((a, b) => (a.user_id === userId ? -1 : b.user_id === userId ? 1 : 0));
  const rowHeight = Math.max(112, height > 0 ? (height - HEAD) / Math.max(1, people.length) : 140);
  const todayIndex = days.indexOf(today);

  function scrollToToday(animated = false) {
    const index = days.indexOf(todayKey());
    if (index >= 0)
      scroller.current?.scrollTo({
        x: Math.max(0, (index - 2) * COL),
        animated,
      });
  }

  function moodFor(uid: string, date: string): MoodKey | null {
    const fromRpc = moods[`${uid}:${date}`];
    if (fromRpc) return fromRpc.mood;
    const doc = docByKey.get(`${uid}:${date}`);
    return doc && isMoodKey(doc.mood) ? doc.mood : null;
  }

  function openCell(uid: string, date: string) {
    const doc = docByKey.get(`${uid}:${date}`) ?? null;
    const mood = moodFor(uid, date);
    if (doc || mood) {
      setEntry({ userId: uid, date, mood, doc, docId: docIdFor(uid, date) });
    } else if (uid === userId && date <= today) {
      router.push({
        pathname: '/space/[spaceId]/diary-form',
        params: { spaceId, date },
      });
    }
  }

  function writeToday() {
    const mine = docByKey.get(`${userId}:${today}`);
    router.push({
      pathname: '/space/[spaceId]/diary-form',
      params: mine ? { spaceId, docId: mine.id, date: today } : { spaceId, date: today },
    });
  }

  async function toggleBookmark(doc: Document) {
    const on = !bookmarks.has(doc.id);
    setBookmarks((current) => {
      const next = new Set(current);
      if (on) next.add(doc.id);
      else next.delete(doc.id);
      return next;
    });
    try {
      await setDiaryBookmark(doc.id, userId, on);
    } catch (e) {
      setError(toMessage(e));
      setRefreshKey((k) => k + 1);
    }
  }

  function jumpTo(y: number, m: number) {
    setMonth({ y, m });
    setPanel(null);
  }

  return (
    <View style={styles.flex}>
      {/* 上の帯：月・しおり・今日・読み直し */}
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={() => setPanel('month')} style={styles.monthButton} hitSlop={6}>
          <AppText variant="title">{`${month.m + 1}月 ${month.y}年`}</AppText>
          <Icon name="chevron-down" size={16} color="textTertiary" />
        </Pressable>
        {view === 'calendar' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${memberName(calMember)}の気分を表示中。人を選ぶ`}
            onPress={() => setPanel('member')}
            style={[styles.memberChip, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <MemberAvatar userId={calMember} name={memberName(calMember)} size={30} />
            <Icon name="chevron-down" size={14} color="textTertiary" />
          </Pressable>
        )}
        <TopIcon icon="bookmark-outline" label="ブックマークした日記" onPress={() => setPanel('bookmarks')} />
        <TopIcon
          icon={view === 'table' ? 'calendar-clear-outline' : 'reorder-three-outline'}
          label={view === 'table' ? 'カレンダーで見る' : 'みんなの表で見る'}
          onPress={() => changeView(view === 'table' ? 'calendar' : 'table')}
        />
        <TopIcon
          icon="refresh-outline"
          label="読み直す"
          onPress={() => {
            setRefreshKey((k) => k + 1);
            setReactionKey((k) => k + 1);
            reload?.();
          }}
        />
      </View>
      <ErrorText message={error} />

      {/* 表（またはカレンダー）。中身は絶対配置にして、高さが中身に引っぱられないようにする */}
      <View
        style={[styles.grid, { borderColor: theme.border }]}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {view === 'calendar' ? (
          <MoodCalendar
            year={month.y}
            month={month.m}
            userId={calMember}
            moodFor={moodFor}
            reactionsFor={reactionsFor}
            canWrite={calMember === userId}
            onPressDay={(date) => openCell(calMember, date)}
          />
        ) : (
          <ScrollView
            style={StyleSheet.absoluteFill}
            contentContainerStyle={styles.gridScroll}
            showsVerticalScrollIndicator={false}>
            <View style={styles.row}>
              {/* 左：メンバー */}
              <View style={{ width: NAME_COL }}>
                <View style={[styles.cornerCell, { height: HEAD, borderColor: theme.border }]} />
                {people.map((m) => (
                  <View key={m.user_id} style={[styles.nameCell, { height: rowHeight, borderColor: theme.border }]}>
                    <MemberAvatar userId={m.user_id} name={memberName(m.user_id)} size={52} />
                    <AppText variant="small" color="textSecondary" numberOfLines={1} style={styles.name}>
                      {memberName(m.user_id)}
                    </AppText>
                  </View>
                ))}
              </View>

              {/* 右：日付（横にスクロール） */}
              <ScrollView
                ref={scroller}
                horizontal
                showsHorizontalScrollIndicator={false}
                onContentSizeChange={() => scrollToToday(false)}
                style={styles.flex}>
                <View>
                  <View
                    style={[
                      styles.row,
                      {
                        height: HEAD,
                        borderBottomWidth: 1,
                        borderColor: theme.border,
                      },
                    ]}>
                    {days.map((date, i) => {
                      const isToday = date === today;
                      const weekday = new Date(month.y, month.m, i + 1).getDay();
                      return (
                        <View
                          key={date}
                          style={[styles.dayHead, { width: COL }, isToday && { backgroundColor: theme.primarySoft }]}>
                          <AppText variant="title" color={isToday ? 'primary' : 'text'}>
                            {i + 1}
                          </AppText>
                          <AppText
                            variant="small"
                            color={isToday ? 'primary' : weekday === 0 ? 'danger' : 'textSecondary'}>
                            {WEEKDAYS[weekday]}
                          </AppText>
                        </View>
                      );
                    })}
                  </View>
                  {people.map((m) => (
                    <View
                      key={m.user_id}
                      style={[
                        styles.row,
                        {
                          height: rowHeight,
                          borderBottomWidth: 1,
                          borderColor: theme.border,
                        },
                      ]}>
                      {days.map((date) => {
                        const mood = moodFor(m.user_id, date);
                        const isToday = date === today;
                        const future = date > today;
                        const mine = m.user_id === userId;
                        return (
                          <Pressable
                            key={date}
                            accessibilityRole="button"
                            accessibilityLabel={`${memberName(m.user_id)}・${Number(date.slice(8))}日${mood ? '' : '・記録なし'}`}
                            disabled={!mood && (!mine || future)}
                            onPress={() => openCell(m.user_id, date)}
                            style={({ pressed }) => [
                              styles.cell,
                              {
                                width: COL,
                                borderColor: theme.border,
                                opacity: pressed ? 0.6 : 1,
                              },
                              isToday && { backgroundColor: theme.primarySoft },
                            ]}>
                            {mood ? (
                              <PopIn>
                                <MoodMark mood={mood} size={48} />
                                <ReactionBadge reactions={reactionsFor(m.user_id, date)} />
                              </PopIn>
                            ) : (
                              <View
                                style={[
                                  styles.dot,
                                  {
                                    backgroundColor: isToday ? theme.primary : theme.border,
                                    opacity: isToday ? 0.45 : 1,
                                  },
                                ]}
                              />
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
            {todayIndex < 0 && (
              <AppText variant="small" color="textTertiary" style={styles.hint}>
                「12月 2026年」のところで、見る月を選べます。
              </AppText>
            )}
          </ScrollView>
        )}

        {/* 左下：さがす　右下：書く */}
        <PopIn style={styles.fabLeft}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="日記をさがす"
            onPress={() => setPanel('search')}
            scaleTo={0.92}
            style={[styles.fab, { backgroundColor: theme.surface, borderColor: theme.line }, hardShadow(theme.shadow)]}>
            <Icon name="search" size={24} />
          </PressableScale>
        </PopIn>
        <PopIn delay={60} style={styles.fabRight}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="今日の日記を書く"
            onPress={writeToday}
            scaleTo={0.92}
            style={[styles.fab, { backgroundColor: theme.primary, borderColor: theme.line }, hardShadow(theme.shadow)]}>
            <Icon name="add" size={32} color="onPrimary" />
          </PressableScale>
        </PopIn>
      </View>

      <DiarySheet
        entry={entry}
        bookmarked={entry?.doc ? bookmarks.has(entry.doc.id) : false}
        onToggleBookmark={toggleBookmark}
        onClose={() => setEntry(null)}
        onReacted={() => setReactionKey((k) => k + 1)}
        onDeleted={() => {
          setRefreshKey((k) => k + 1);
          reload?.();
        }}
      />

      <ListPanel
        visible={panel !== null}
        title={
          panel === 'month'
            ? '月をえらぶ'
            : panel === 'search'
              ? '日記をさがす'
              : panel === 'member'
                ? 'だれの気分を見る？'
                : 'ブックマークした日記'
        }
        onClose={() => setPanel(null)}>
        {panel === 'month' && <MonthList current={month} onPick={jumpTo} />}
        {panel === 'member' && (
          <ScrollView contentContainerStyle={styles.listContent}>
            {people.map((m) => {
              const selected = m.user_id === calMember;
              return (
                <Pressable
                  key={m.user_id}
                  accessibilityRole="button"
                  onPress={() => {
                    setCalMember(m.user_id);
                    setPanel(null);
                  }}
                  style={[
                    styles.listRow,
                    styles.diaryRow,
                    {
                      backgroundColor: selected ? theme.primarySoft : theme.surface,
                      borderColor: theme.border,
                    },
                  ]}>
                  <MemberAvatar userId={m.user_id} name={memberName(m.user_id)} size={36} />
                  <AppText variant="heading" color={selected ? 'primary' : 'text'} style={styles.flex}>
                    {m.user_id === userId ? `${memberName(m.user_id)}（自分）` : memberName(m.user_id)}
                  </AppText>
                  {selected && <Icon name="checkmark" size={20} color="primary" />}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        {panel === 'search' && (
          <SearchList
            docs={docs}
            onOpen={(d) => {
              setPanel(null);
              setEntry({
                userId: d.created_by,
                date: d.diary_date ?? '',
                mood: isMoodKey(d.mood) ? d.mood : null,
                doc: d,
                docId: d.id,
              });
            }}
          />
        )}
        {panel === 'bookmarks' && (
          <DiaryList
            docs={docs.filter((d) => bookmarks.has(d.id))}
            empty="ブックマークした日記はまだありません。日記を開いて、しおりのボタンを押すと追加できます。"
            onOpen={(d) => {
              setPanel(null);
              setEntry({
                userId: d.created_by,
                date: d.diary_date ?? '',
                mood: isMoodKey(d.mood) ? d.mood : null,
                doc: d,
                docId: d.id,
              });
            }}
          />
        )}
      </ListPanel>
    </View>
  );
}

/** 1 人の 1 か月の気分をカレンダーで見る */
function MoodCalendar({
  year,
  month,
  userId,
  moodFor,
  reactionsFor,
  canWrite,
  onPressDay,
}: {
  year: number;
  month: number;
  userId: string;
  moodFor: (uid: string, date: string) => MoodKey | null;
  reactionsFor: (uid: string, date: string) => DiaryReaction[];
  canWrite: boolean;
  onPressDay: (date: string) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const today = todayKey();
  const days = monthDays(year, month);
  const lead = new Date(year, month, 1).getDay();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const cellW = width / 7;
  const circle = Math.min(46, cellW - 12);

  // この月のまとめ
  const recorded = days.map((d) => moodFor(userId, d)).filter((m): m is MoodKey => m !== null);
  const counts = MoodOrder.map((mood) => ({
    mood,
    n: recorded.filter((m) => m === mood).length,
  })).filter((c) => c.n > 0);
  const top = [...counts].sort((a, b) => b.n - a.n)[0];
  // 連続：今日（まだなら昨日）から、さかのぼって続けて記録した日数
  let streak = 0;
  const cursor = new Date();
  if (!moodFor(userId, toDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (moodFor(userId, toDateKey(cursor)) && streak < 400) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return (
    <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={styles.calScroll}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={[styles.row, styles.calHead, { borderColor: theme.border }]}>
          {WEEKDAYS.map((w, i) => (
            <AppText
              key={w}
              variant="label"
              style={[styles.calWeekday, i === 0 && { color: theme.danger }, i === 6 && { color: theme.primary }]}
              color={i === 0 || i === 6 ? undefined : 'textSecondary'}>
              {w}
            </AppText>
          ))}
        </View>
        {width > 0 && (
          <View style={styles.calGrid}>
            {cells.map((date, i) => {
              if (!date) return <View key={`e${i}`} style={{ width: cellW, height: circle + 32 }} />;
              const mood = moodFor(userId, date);
              const isToday = date === today;
              const future = date > today;
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={`${Number(date.slice(8))}日${mood ? `・${Moods[mood].label}` : '・記録なし'}`}
                  disabled={!mood && (!canWrite || future)}
                  onPress={() => onPressDay(date)}
                  style={({ pressed }) => [
                    styles.calCell,
                    {
                      width: cellW,
                      height: circle + 32,
                      opacity: pressed ? 0.6 : 1,
                    },
                  ]}>
                  <AppText variant="label" color={isToday ? 'primary' : 'text'}>
                    {Number(date.slice(8))}
                  </AppText>
                  {mood ? (
                    <PopIn>
                      <MoodMark mood={mood} size={circle} />
                      <ReactionBadge reactions={reactionsFor(userId, date)} size={18} />
                    </PopIn>
                  ) : (
                    <View
                      style={{
                        width: circle,
                        height: circle,
                        borderRadius: Radius.round,
                        borderWidth: isToday ? 2.5 : 1.5,
                        borderColor: isToday ? theme.primary : theme.border,
                        opacity: future ? 0.6 : 1,
                      }}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={[styles.summary, { backgroundColor: theme.surface, borderColor: theme.line }, hardShadow(theme.shadow)]}>
          {top ? (
            <MoodMark mood={top.mood} size={34} />
          ) : (
            <Icon name="calendar-outline" size={28} color="textTertiary" />
          )}
          <AppText color="textSecondary" style={styles.flex}>
            {`${month + 1}月の記録 `}
            <AppText variant="heading">{`${recorded.length}日`}</AppText>
            {top
              ? counts.length === 1
                ? ` ― ぜんぶ「${Moods[top.mood].label}」`
                : ` ― いちばん多いのは「${Moods[top.mood].label}」`
              : ' ― まだ記録がありません'}
          </AppText>
          {streak > 0 && (
            <AppText variant="label" style={{ color: Moods.great.color }}>
              {`連続 ${streak}日`}
            </AppText>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function TopIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.topIcon, pressed && { opacity: 0.5 }]}>
      <Icon name={icon} size={24} />
    </Pressable>
  );
}

function ListPanel({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="閉じる" style={styles.backdrop} onPress={onClose} />
      <View style={styles.panelWrap} pointerEvents="box-none">
        <View
          style={[
            styles.panel,
            {
              backgroundColor: theme.background,
              borderColor: theme.line,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}>
          <View style={styles.panelHead}>
            <AppText variant="title" style={styles.flex}>
              {title}
            </AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="閉じる" onPress={onClose} hitSlop={8}>
              <Icon name="close" size={24} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

function MonthList({ current, onPick }: { current: { y: number; m: number }; onPick: (y: number, m: number) => void }) {
  const theme = useTheme();
  const now = new Date();
  const months = Array.from({ length: 24 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - i, 1));
  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      {months.map((d) => {
        const selected = d.getFullYear() === current.y && d.getMonth() === current.m;
        return (
          <Pressable
            key={`${d.getFullYear()}-${d.getMonth()}`}
            accessibilityRole="button"
            onPress={() => onPick(d.getFullYear(), d.getMonth())}
            style={[
              styles.listRow,
              {
                backgroundColor: selected ? theme.primarySoft : theme.surface,
                borderColor: theme.border,
              },
            ]}>
            <AppText
              variant="heading"
              color={selected ? 'primary' : 'text'}>{`${d.getFullYear()}年 ${d.getMonth() + 1}月`}</AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function SearchList({ docs, onOpen }: { docs: Document[]; onOpen: (doc: Document) => void }) {
  const theme = useTheme();
  const type = useTypography();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const results = q ? docs.filter((d) => `${d.title}\n${d.body}`.toLowerCase().includes(q)) : [];
  return (
    <>
      <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Icon name="search" size={18} color="textTertiary" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          autoFocus
          placeholder="ことばで日記をさがす"
          placeholderTextColor={theme.textTertiary}
          style={[styles.flex, type.body, styles.searchInput, { color: theme.text }]}
        />
      </View>
      {q ? (
        <DiaryList docs={results} empty="見つかりませんでした。" onOpen={onOpen} />
      ) : (
        <AppText variant="small" color="textTertiary">
          自分の日記と、メンバーが公開している日記からさがします。
        </AppText>
      )}
    </>
  );
}

function DiaryList({ docs, empty, onOpen }: { docs: Document[]; empty: string; onOpen: (doc: Document) => void }) {
  const theme = useTheme();
  const { memberName } = useSpace();
  if (docs.length === 0) return <EmptyState icon="journal-outline" title="ありません" message={empty} />;
  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      {docs.map((d, i) => (
        <FadeInView key={d.id} index={i}>
          <PressableScale
            accessibilityRole="button"
            onPress={() => onOpen(d)}
            style={[styles.listRow, styles.diaryRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {isMoodKey(d.mood) && <MoodMark mood={d.mood} size={36} />}
            <View style={styles.flex}>
              <AppText variant="label" color="textSecondary">
                {`${(d.diary_date ?? '').replace(/-/g, '/')}・${memberName(d.created_by)}`}
              </AppText>
              <AppText numberOfLines={2}>{d.body.trim() || '（日記は書かれていません）'}</AppText>
            </View>
          </PressableScale>
        </FadeInView>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  monthButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    flex: 1,
  },
  topIcon: { padding: Spacing.two },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingLeft: 3,
    paddingRight: Spacing.two,
    paddingVertical: 3,
  },
  calScroll: { paddingHorizontal: Spacing.two, paddingBottom: 110 },
  calHead: { borderBottomWidth: 1, paddingVertical: Spacing.two },
  calWeekday: { flex: 1, textAlign: 'center' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: Spacing.two },
  calCell: {
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingTop: Spacing.two,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1.5,
    padding: Spacing.three + 2,
    marginTop: Spacing.three,
    marginHorizontal: Spacing.two,
  },
  grid: { flex: 1, borderTopWidth: 1, marginHorizontal: -Spacing.three },
  gridScroll: { flexGrow: 1, paddingBottom: 96 },
  cornerCell: { borderBottomWidth: 1 },
  nameCell: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one + 2,
    borderBottomWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: Spacing.one,
  },
  name: { maxWidth: NAME_COL - 8, textAlign: 'center' },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 2,
    paddingTop: Spacing.four - 4,
    borderTopLeftRadius: Radius.medium,
    borderTopRightRadius: Radius.medium,
  },
  cell: { alignItems: 'center', justifyContent: 'center', borderRightWidth: 1 },
  dot: { width: 12, height: 12, borderRadius: Radius.round },
  hint: { textAlign: 'center', marginTop: Spacing.three },
  fab: {
    width: 60,
    height: 60,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    
  },
  fabLeft: { position: 'absolute', bottom: Spacing.three, left: Spacing.three },
  fabRight: { position: 'absolute', bottom: Spacing.three, right: Spacing.three },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  panelWrap: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    height: '75%',
    borderTopWidth: 1.5,
    padding: Spacing.four - 4,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth + 40,
    alignSelf: 'center',
  },
  panelHead: { flexDirection: 'row', alignItems: 'center' },
  listContent: { gap: Spacing.two, paddingBottom: Spacing.four },
  listRow: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
  },
  diaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
  },
  searchInput: {
    paddingVertical: Spacing.two + 2,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
