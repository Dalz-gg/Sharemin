import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { FadeInLeft, FadeInRight, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MonthView } from '@/components/calendar/month-view';
import { AddSquare, BoxButton, EntryRow, InkBox, openEntry } from '@/components/calendar/shared';
import { TimeGrid } from '@/components/calendar/time-grid';
import { WeekStrip } from '@/components/calendar/week-strip';
import { YearView } from '@/components/calendar/year-view';
import { Durations, enterFade, FadeInView } from '@/components/motion';
import { AppText, Icon, SectionTitle, type IconName } from '@/components/ui';
import { MaxContentWidth, softShadow, Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CalendarEntry, fetchCalendarEntries, groupByDay } from '@/lib/calendar-entries';
import {
  type CalendarView,
  type DaysCount,
  TextScale,
  updateCalendarSettings,
  useCalendarSettings,
} from '@/lib/calendar-settings';
import { toMessage } from '@/lib/errors';
import { addDays, formatDay, fromDateKey, monthGrid, startOfWeek, subscribeToSpaceEvents, toDateKey } from '@/lib/events';
import { holidayNameByKey } from '@/lib/holidays';
import { syncReminders } from '@/lib/reminders';
import { useSpace } from '@/lib/space-context';
import { subscribeToWishes } from '@/lib/wishes';

/**
 * 表示が入れ替わるときの動き
 * 次へ動いたときは右から、前へ動いたときは左から、表示を変えたときはその場でふわっと出す
 */
function enterFor(direction: -1 | 0 | 1) {
  if (direction === 1) return FadeInRight.duration(Durations.normal).reduceMotion(ReduceMotion.System);
  if (direction === -1) return FadeInLeft.duration(Durations.normal).reduceMotion(ReduceMotion.System);
  return enterFade();
}

/** 月の英語の略（大きな見出しの横に小さく添える） */
const MonthsEn = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

/** 下に浮かぶボタンの分、表示の下に空けておく高さ */
const BOTTOM_RESERVE = 68;

type MenuOption = {
  label: string;
  icon: IconName;
  view: CalendarView;
  daysCount?: DaysCount;
  monthList?: boolean;
};

const MenuOptions: MenuOption[] = [
  { label: '年', icon: 'grid-outline', view: 'year' },
  { label: '月', icon: 'calendar-outline', view: 'month', monthList: false },
  { label: '月と一覧', icon: 'list-outline', view: 'month', monthList: true },
  { label: '1日', icon: 'square-outline', view: 'days', daysCount: 1 },
  { label: '2日', icon: 'pause-outline', view: 'days', daysCount: 2 },
  { label: '3日', icon: 'reorder-three-outline', view: 'days', daysCount: 3 },
  { label: '週', icon: 'barcode-outline', view: 'days', daysCount: 7 },
];

/**
 * カレンダーのタブ
 * 年 → 月 → 日ごと の順に開いていき、左上のボタンで 1 つ前に戻る。左右にスライドすると前後へ動く。
 */
export default function CalendarTab() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const settings = useCalendarSettings();
  const { spaceId } = useSpace();
  const today = toDateKey(new Date());
  const { view, daysCount } = settings;
  const scale = TextScale[settings.textSize];

  // このタブだけ、上のスペース名の帯を出さずに画面を広く使う
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  /** 選んでいる日（どの年・月・日を表示するかの基準） */
  const [selected, setSelected] = useState(today);
  const [entries, setEntries] = useState<CalendarEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [areaHeight, setAreaHeight] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  /** 最後に動いた向き（入れ替わるときの動きに使う） */
  const [direction, setDirection] = useState<-1 | 0 | 1>(0);

  const anchor = fromDateKey(selected);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();

  // 表示している期間
  const range = useMemo(() => {
    const base = fromDateKey(selected);
    if (view === 'month' || view === 'year') {
      const days = monthGrid(base.getFullYear(), base.getMonth(), settings.weekStart);
      return { from: days[0], to: addDays(days[days.length - 1], 1) };
    }
    const from = daysCount === 7 ? startOfWeek(base, settings.weekStart) : base;
    return { from, to: addDays(from, daysCount) };
  }, [selected, view, daysCount, settings.weekStart]);
  const fromKey = toDateKey(range.from);
  const toKey = toDateKey(range.to);
  const visibleDays = useMemo(
    () => Array.from({ length: daysCount }, (_, i) => addDays(fromDateKey(fromKey), i)),
    [fromKey, daysCount],
  );

  const load = useCallback(async () => {
    if (view === 'year') return;
    try {
      setError(null);
      // 何日かにまたがる予定も拾えるよう、少し前から読む
      const result = await fetchCalendarEntries(
        spaceId,
        addDays(fromDateKey(fromKey), -7),
        fromDateKey(toKey),
        settings,
        theme.primary,
      );
      setEntries(result.entries);
      setWarning(result.warning);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [view, spaceId, fromKey, toKey, settings, theme.primary]);

  useFocusEffect(
    useCallback(() => {
      load();
      // カレンダーを開いたら、この端末のリマインダーを予約し直す
      syncReminders();
    }, [load]),
  );

  // 友達が予定ややりたいことを変えたら、すぐ読み直す（リマインダーも作り直す）
  useEffect(() => {
    const stopEvents = subscribeToSpaceEvents(spaceId, () => {
      load();
      syncReminders();
    });
    const stopWishes = settings.showWishes ? subscribeToWishes(spaceId, load) : () => {};
    return () => {
      stopEvents();
      stopWishes();
    };
  }, [spaceId, load, settings.showWishes]);

  const byDay = useMemo(() => groupByDay(entries ?? []), [entries]);

  function setView(next: CalendarView, extra: Partial<{ daysCount: DaysCount; monthList: boolean }> = {}) {
    setDirection(0);
    updateCalendarSettings({ view: next, ...extra });
  }

  function move(diff: number) {
    setDirection(diff > 0 ? 1 : -1);
    if (view === 'year') {
      setSelected(toDateKey(new Date(year + diff, month, 1)));
    } else if (view === 'month') {
      const next = new Date(year, month + diff, 1);
      // 今月に戻ったら今日を、ほかの月なら 1 日を選ぶ
      const isThisMonth = toDateKey(next).slice(0, 7) === today.slice(0, 7);
      setSelected(isThisMonth ? today : toDateKey(next));
    } else {
      setSelected(toDateKey(addDays(anchor, diff * daysCount)));
    }
  }

  // 左右にスライドしたら、前後の期間へ動く（縦のスクロールとは、動いた向きで見分ける）
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  function onTouchStart(e: GestureResponderEvent) {
    touchStart.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  }
  function onTouchEnd(e: GestureResponderEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const dx = e.nativeEvent.pageX - start.x;
    const dy = e.nativeEvent.pageY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) move(dx < 0 ? 1 : -1);
  }

  function openForm(date: string, time?: string) {
    router.push({
      pathname: '/space/[spaceId]/event-form',
      params: time ? { spaceId, date, time } : { spaceId, date },
    });
  }

  function pressMonthDay(key: string) {
    setSelected(key);
    if (!settings.monthList) setView('days');
  }

  function goBackLevel() {
    if (view === 'days') setView('month');
    else if (view === 'month') setView('year');
  }

  const backLabel = view === 'days' ? `${month + 1}月` : `${year}年`;
  const selectedItems = byDay.get(selected) ?? [];
  const selectedHoliday = settings.showHolidays ? holidayNameByKey(selected) : null;
  /** いま見ている期間（変わったら、表示を入れ替える動きを出す） */
  const periodKey = `${view}:${view === 'year' ? year : view === 'month' ? `${year}-${month}` : fromKey}:${daysCount}`;
  const selectDay = (key: string) => {
    setDirection(0);
    setSelected(key);
  };
  const bigTitle = view === 'year' ? `${year}年` : view === 'month' ? `${month + 1}月` : null;
  const monthHeight = settings.monthList ? Math.round(areaHeight * 0.6) : areaHeight - BOTTOM_RESERVE;

  return (
    <View style={[styles.flex, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <View style={styles.inner}>
        {/* 上のボタン：1 つ前に戻る ／ 表示の切り替え・検索・追加 */}
        <View style={styles.topBar}>
          {/* 年の表示がいちばん上なので、そこでは戻るを出さない */}
          {view === 'year' ? (
            <View />
          ) : (
            <InkBox>
              <BoxButton icon="chevron-back" text={backLabel} label={`${backLabel}に戻る`} onPress={goBackLevel} />
            </InkBox>
          )}
          <InkBox>
            <BoxButton icon="layers-outline" label="表示を切り替える" onPress={() => setMenuOpen(true)} />
            <BoxButton
              icon="search-outline"
              label="予定を検索"
              onPress={() => router.push({ pathname: '/space/[spaceId]/calendar-search', params: { spaceId } })}
            />
          </InkBox>
        </View>

        {bigTitle && (
          <Animated.View key={periodKey} entering={enterFor(direction)}>
            <View style={styles.titleRow}>
              <AppText variant="display" style={styles.bigTitle}>
                {bigTitle}
              </AppText>
              <AppText variant="meta" color="textSecondary">
                {view === 'year' ? 'YEAR' : `${year} — ${MonthsEn[month]}`}
              </AppText>
            </View>
          </Animated.View>
        )}
        {view === 'days' && (
          <WeekStrip
            selected={anchor}
            visibleKeys={visibleDays.map(toDateKey)}
            today={today}
            settings={settings}
            onSelect={selectDay}
          />
        )}

        {(error || warning) && (
          <AppText variant="small" color={error ? 'danger' : 'textTertiary'} style={styles.message}>
            {error ?? warning}
          </AppText>
        )}

        {/* 表示の本体（残りの高さいっぱい。左右のスライドで前後へ） */}
        <View
          style={styles.flex}
          onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}>
          <Animated.View key={periodKey} entering={enterFor(direction)} style={styles.flex}>
          {view === 'year' && (
            <YearView
              year={year}
              today={today}
              settings={settings}
              bottomInset={BOTTOM_RESERVE}
              onPressMonth={(m) => {
                const now = new Date();
                const isThisMonth = year === now.getFullYear() && m === now.getMonth();
                setSelected(isThisMonth ? today : toDateKey(new Date(year, m, 1)));
                setView('month');
              }}
            />
          )}

          {view === 'month' && areaHeight > 0 && (
            <View style={styles.flex}>
              <MonthView
                year={year}
                month={month}
                today={today}
                selected={selected}
                entries={entries ?? []}
                settings={settings}
                height={monthHeight}
                showSelection={settings.monthList}
                onPressDay={pressMonthDay}
                onLongPressDay={(key) => openForm(key)}
              />
              {settings.monthList && (
                <ScrollView
                  style={[styles.flex, styles.listTop, { borderColor: theme.border }]}
                  contentContainerStyle={[styles.dayList, { paddingBottom: BOTTOM_RESERVE }]}>
                  <SectionTitle
                    title={`${formatDay(anchor)}${selected === today ? '・今日' : ''}${
                      selectedHoliday ? `・${selectedHoliday}` : ''
                    }`}
                  />
                  {entries !== null && selectedItems.length === 0 && (
                    <AppText color="textTertiary">この日の予定はありません。</AppText>
                  )}
                  {selectedItems.map((entry, i) => (
                    <FadeInView key={`${selected}:${entry.key}`} index={i}>
                      <EntryRow entry={entry} spaceId={spaceId} scale={scale} />
                    </FadeInView>
                  ))}
                </ScrollView>
              )}
            </View>
          )}

          {view === 'days' && (
            <TimeGrid
              days={visibleDays}
              today={today}
              byDay={byDay}
              settings={settings}
              bottomInset={BOTTOM_RESERVE}
              onPressSlot={(date, hour) => openForm(date, `${String(hour).padStart(2, '0')}:00`)}
              onPressEntry={(entry) => openEntry(entry, spaceId)}
            />
          )}
          </Animated.View>
        </View>
      </View>

      {/* 下に浮かぶボタン：今日 ／ カレンダーの設定・これからの予定 */}
      <View style={styles.bottomBar} pointerEvents="box-none">
        <InkBox>
          <BoxButton text="今日" label="今日に戻る" onPress={() => selectDay(today)} />
        </InkBox>
        <View style={styles.bottomRight}>
          <InkBox>
          <BoxButton
            icon="calendar-outline"
            label="カレンダーの設定"
            onPress={() => router.push({ pathname: '/space/[spaceId]/calendar-settings', params: { spaceId } })}
          />
          <BoxButton
            icon="file-tray-outline"
            label="これからの予定"
            onPress={() =>
              router.push({ pathname: '/space/[spaceId]/calendar-search', params: { spaceId, mode: 'upcoming' } })
            }
          />
          </InkBox>
          <AddSquare label={`${formatDay(anchor)}に予定を追加`} onPress={() => openForm(selected)} />
        </View>
      </View>

      {/* 表示の切り替えメニュー */}
      <Modal transparent visible={menuOpen} animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.flex} accessibilityLabel="メニューを閉じる" onPress={() => setMenuOpen(false)}>
          <Animated.View
            entering={enterFade()}
            style={[
              styles.menu,
              { top: insets.top + 60, backgroundColor: theme.surface, borderColor: theme.border },
              softShadow(theme.shadow, 2),
            ]}>
            {MenuOptions.map((option) => {
              const current =
                option.view === view &&
                (option.view !== 'days' || option.daysCount === daysCount) &&
                (option.view !== 'month' || option.monthList === settings.monthList);
              return (
                <Pressable
                  key={option.label}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: current }}
                  onPress={() => {
                    setMenuOpen(false);
                    setView(option.view, {
                      ...(option.daysCount ? { daysCount: option.daysCount } : {}),
                      ...(option.monthList !== undefined ? { monthList: option.monthList } : {}),
                    });
                  }}
                  style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.surfaceMuted }]}>
                  <Icon
                    name={current ? 'checkmark' : option.icon}
                    size={18}
                    color={current ? 'primary' : 'textSecondary'}
                  />
                  <AppText variant={current ? 'heading' : 'body'} color={current ? 'primary' : 'text'}>
                    {option.label}
                  </AppText>
                </Pressable>
              );
            })}
            <View style={[styles.menuDivider, { backgroundColor: theme.border }]} />
            <Pressable
              accessibilityRole="menuitem"
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/space/[spaceId]/calendar-settings', params: { spaceId } });
              }}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: theme.surfaceMuted }]}>
              <Icon name="options-outline" size={18} color="textSecondary" />
              <AppText>カレンダーの設定</AppText>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inner: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  bigTitle: { fontSize: 36, lineHeight: 46 },
  message: { paddingHorizontal: Spacing.three },
  listTop: { borderTopWidth: StyleSheet.hairlineWidth },
  dayList: { gap: Spacing.two, padding: Spacing.three },
  bottomBar: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: Spacing.two + 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  bottomRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  menu: {
    borderRadius: Radius.large,
    position: 'absolute',
    right: Spacing.three,
    width: 210,
    borderWidth: 1,
    paddingVertical: Spacing.one,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  menuDivider: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.one },
});
