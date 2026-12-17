/**
 * 日記：メンバー（縦）× 日付（横）の表に、その日の気分を並べる
 *   ・マスを押すと、日記の詳しい表示（コメントもここ）
 *   ・自分の空いたマス・右下の「＋」で日記を書く
 *   ・左下の虫めがねで日記をさがす。上のしおりでブックマークした日記
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberAvatar } from '@/components/member-avatar';
import { MoodMark } from '@/components/mood-mark';
import { AppText, EmptyState, ErrorText, Icon, type IconName } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { fetchDiaryBookmarks, setDiaryBookmark } from '@/lib/diary';
import { fetchSpaceMoods, isMoodKey, todayKey, toDateKey, type Document, type MoodKey } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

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
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [moods, setMoods] = useState<Record<string, MoodKey>>({});
  const [error, setError] = useState<string | null>(null);
  const [height, setHeight] = useState(0);
  const [entry, setEntry] = useState<DiaryEntry | null>(null);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<'month' | 'search' | 'bookmarks' | null>(null);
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
        setMoods(Object.fromEntries(list.map((m) => [`${m.user_id}:${m.diary_date}`, m.mood])));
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

  const people = [...members].sort((a, b) => (a.user_id === userId ? -1 : b.user_id === userId ? 1 : 0));
  const rowHeight = Math.max(112, height > 0 ? (height - HEAD) / Math.max(1, people.length) : 140);
  const todayIndex = days.indexOf(today);

  function scrollToToday(animated = false) {
    const index = days.indexOf(todayKey());
    if (index >= 0) scroller.current?.scrollTo({ x: Math.max(0, (index - 2) * COL), animated });
  }

  function moodFor(uid: string, date: string): MoodKey | null {
    const fromRpc = moods[`${uid}:${date}`];
    if (fromRpc) return fromRpc;
    const doc = docByKey.get(`${uid}:${date}`);
    return doc && isMoodKey(doc.mood) ? doc.mood : null;
  }

  function openCell(uid: string, date: string) {
    const doc = docByKey.get(`${uid}:${date}`) ?? null;
    const mood = moodFor(uid, date);
    if (doc || mood) {
      setEntry({ userId: uid, date, mood, doc });
    } else if (uid === userId && date <= today) {
      router.push({ pathname: '/space/[spaceId]/diary-form', params: { spaceId, date } });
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
        <TopIcon icon="bookmark-outline" label="ブックマークした日記" onPress={() => setPanel('bookmarks')} />
        <TopIcon
          icon="calendar-clear-outline"
          label="今日へ"
          onPress={() => {
            setMonth({ y: now.getFullYear(), m: now.getMonth() });
            setTimeout(() => scrollToToday(true), 50);
          }}
        />
        <TopIcon
          icon="refresh-outline"
          label="読み直す"
          onPress={() => {
            setRefreshKey((k) => k + 1);
            reload?.();
          }}
        />
      </View>
      <ErrorText message={error} />

      {/* 表 */}
      <View style={[styles.grid, { borderColor: theme.border }]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {/* 表の中身を絶対配置にして、表の高さが中身に引っぱられないようにする（行の高さを画面に合わせるため） */}
        <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={styles.gridScroll} showsVerticalScrollIndicator={false}>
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
                <View style={[styles.row, { height: HEAD, borderBottomWidth: 1, borderColor: theme.border }]}>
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
                        <AppText variant="small" color={isToday ? 'primary' : weekday === 0 ? 'danger' : 'textSecondary'}>
                          {WEEKDAYS[weekday]}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
                {people.map((m) => (
                  <View key={m.user_id} style={[styles.row, { height: rowHeight, borderBottomWidth: 1, borderColor: theme.border }]}>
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
                            { width: COL, borderColor: theme.border, opacity: pressed ? 0.6 : 1 },
                            isToday && { backgroundColor: theme.primarySoft },
                          ]}>
                          {mood ? (
                            <MoodMark mood={mood} size={48} />
                          ) : (
                            <View style={[styles.dot, { backgroundColor: isToday ? theme.primary : theme.border, opacity: isToday ? 0.45 : 1 }]} />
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
              カレンダーのボタンで今日に戻れます。
            </AppText>
          )}
        </ScrollView>

        {/* 左下：さがす　右下：書く */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="日記をさがす"
          onPress={() => setPanel('search')}
          style={[styles.fab, styles.fabLeft, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Icon name="search" size={24} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="今日の日記を書く"
          onPress={writeToday}
          style={[styles.fab, styles.fabRight, { backgroundColor: theme.primary, borderColor: theme.primary }]}>
          <Icon name="add" size={32} color="onPrimary" />
        </Pressable>
      </View>

      <DiarySheet
        entry={entry}
        bookmarked={entry?.doc ? bookmarks.has(entry.doc.id) : false}
        onToggleBookmark={toggleBookmark}
        onClose={() => setEntry(null)}
        onDeleted={() => {
          setRefreshKey((k) => k + 1);
          reload?.();
        }}
      />

      <ListPanel
        visible={panel !== null}
        title={panel === 'month' ? '月をえらぶ' : panel === 'search' ? '日記をさがす' : 'ブックマークした日記'}
        onClose={() => setPanel(null)}>
        {panel === 'month' && <MonthList current={month} onPick={jumpTo} />}
        {panel === 'search' && (
          <SearchList
            docs={docs}
            onOpen={(d) => {
              setPanel(null);
              setEntry({ userId: d.created_by, date: d.diary_date ?? '', mood: isMoodKey(d.mood) ? d.mood : null, doc: d });
            }}
          />
        )}
        {panel === 'bookmarks' && (
          <DiaryList
            docs={docs.filter((d) => bookmarks.has(d.id))}
            empty="ブックマークした日記はまだありません。日記を開いて、しおりのボタンを押すと追加できます。"
            onOpen={(d) => {
              setPanel(null);
              setEntry({ userId: d.created_by, date: d.diary_date ?? '', mood: isMoodKey(d.mood) ? d.mood : null, doc: d });
            }}
          />
        )}
      </ListPanel>
    </View>
  );
}

function TopIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.topIcon, pressed && { opacity: 0.5 }]}>
      <Icon name={icon} size={24} />
    </Pressable>
  );
}

function ListPanel({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="閉じる" style={styles.backdrop} onPress={onClose} />
      <View style={styles.panelWrap} pointerEvents="box-none">
        <View style={[styles.panel, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.three }]}>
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
            style={[styles.listRow, { backgroundColor: selected ? theme.primarySoft : theme.surface, borderColor: theme.border }]}>
            <AppText variant="heading" color={selected ? 'primary' : 'text'}>{`${d.getFullYear()}年 ${d.getMonth() + 1}月`}</AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function SearchList({ docs, onOpen }: { docs: Document[]; onOpen: (doc: Document) => void }) {
  const theme = useTheme();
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
          style={[styles.flex, Typography.body, styles.searchInput, { color: theme.text }]}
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
      {docs.map((d) => (
        <Pressable
          key={d.id}
          accessibilityRole="button"
          onPress={() => onOpen(d)}
          style={({ pressed }) => [styles.listRow, styles.diaryRow, { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}>
          {isMoodKey(d.mood) && <MoodMark mood={d.mood} size={36} />}
          <View style={styles.flex}>
            <AppText variant="label" color="textSecondary">
              {`${(d.diary_date ?? '').replace(/-/g, '/')}・${memberName(d.created_by)}`}
            </AppText>
            <AppText numberOfLines={2}>{d.body.trim() || '（日記は書かれていません）'}</AppText>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginBottom: Spacing.two },
  monthButton: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, flex: 1 },
  topIcon: { padding: Spacing.two },
  grid: { flex: 1, borderTopWidth: 1, marginHorizontal: -Spacing.three },
  gridScroll: { flexGrow: 1, paddingBottom: 96 },
  cornerCell: { borderBottomWidth: 1 },
  nameCell: { alignItems: 'center', justifyContent: 'center', gap: Spacing.one + 2, borderBottomWidth: 1, borderRightWidth: 1, paddingHorizontal: Spacing.one },
  name: { maxWidth: NAME_COL - 8, textAlign: 'center' },
  dayHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 2, paddingTop: Spacing.four - 4, borderTopLeftRadius: Radius.medium, borderTopRightRadius: Radius.medium },
  cell: { alignItems: 'center', justifyContent: 'center', borderRightWidth: 1 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  hint: { textAlign: 'center', marginTop: Spacing.three },
  fab: {
    position: 'absolute',
    bottom: Spacing.three,
    width: 64,
    height: 64,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 14px rgba(0,0,0,0.18)',
  },
  fabLeft: { left: Spacing.three },
  fabRight: { right: Spacing.three },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  panelWrap: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    height: '75%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: Spacing.four - 4,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth + 40,
    alignSelf: 'center',
  },
  panelHead: { flexDirection: 'row', alignItems: 'center' },
  listContent: { gap: Spacing.two, paddingBottom: Spacing.four },
  listRow: { borderWidth: 1, borderRadius: Radius.medium, padding: Spacing.three },
  diaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.three },
  searchInput: { paddingVertical: Spacing.two + 2, outlineStyle: 'solid', outlineWidth: 0 },
});
