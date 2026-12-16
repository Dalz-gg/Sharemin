import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { MonthView } from '@/components/calendar/month-view';
import { AddButton, EntryRow, openEntry } from '@/components/calendar/shared';
import { TimeGrid } from '@/components/calendar/time-grid';
import { AppText, Button, ErrorText, IconButton, SectionTitle, SegmentedControl } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { type CalendarEntry, fetchCalendarEntries, groupByDay } from '@/lib/calendar-entries';
import {
  type CalendarView,
  TextScale,
  updateCalendarSettings,
  useCalendarSettings,
} from '@/lib/calendar-settings';
import { toMessage } from '@/lib/errors';
import {
  addDays,
  formatDay,
  formatMonth,
  fromDateKey,
  monthGrid,
  startOfWeek,
  subscribeToSpaceEvents,
  toDateKey,
  Weekdays,
} from '@/lib/events';
import { holidayNameByKey } from '@/lib/holidays';
import { syncReminders } from '@/lib/reminders';
import { useSpace } from '@/lib/space-context';
import { subscribeToTodos } from '@/lib/todos';
import { subscribeToWishes } from '@/lib/wishes';

const ViewOptions: { value: CalendarView; label: string }[] = [
  { value: 'month', label: '月' },
  { value: 'week', label: '週' },
  { value: 'day', label: '日' },
];

/** カレンダーのタブ：月・週・日の表示を切り替えて、予定・記念日・TODO・端末の予定を見る */
export default function CalendarTab() {
  const theme = useTheme();
  const settings = useCalendarSettings();
  const { spaceId } = useSpace();
  const userId = useUserId();
  const today = toDateKey(new Date());
  const view = settings.view;
  const scale = TextScale[settings.textSize];

  /** 選んでいる日（月・週・日のどれを表示するかの基準にもなる） */
  const [selected, setSelected] = useState(today);
  const [entries, setEntries] = useState<CalendarEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [areaHeight, setAreaHeight] = useState(0);

  const anchor = fromDateKey(selected);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();

  // 表示している期間
  const range = useMemo(() => {
    const base = fromDateKey(selected);
    if (view === 'month') {
      const days = monthGrid(base.getFullYear(), base.getMonth(), settings.weekStart);
      return { from: days[0], to: addDays(days[days.length - 1], 1) };
    }
    if (view === 'week') {
      const from = startOfWeek(base, settings.weekStart);
      return { from, to: addDays(from, 7) };
    }
    return { from: base, to: addDays(base, 1) };
  }, [selected, view, settings.weekStart]);
  const fromKey = toDateKey(range.from);
  const toKey = toDateKey(range.to);

  const load = useCallback(async () => {
    try {
      setError(null);
      // 何日かにまたがる予定も拾えるよう、少し前から読む
      const result = await fetchCalendarEntries(
        spaceId,
        addDays(fromDateKey(fromKey), -7),
        fromDateKey(toKey),
        settings,
        theme.primary,
        userId,
      );
      setEntries(result.entries);
      setWarning(result.warning);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId, fromKey, toKey, settings, theme.primary, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
      // カレンダーを開いたら、この端末のリマインダーを予約し直す
      syncReminders();
    }, [load]),
  );

  // 友達が予定や TODO を変えたら、すぐ読み直す（リマインダーも作り直す）
  useEffect(() => {
    const stopEvents = subscribeToSpaceEvents(spaceId, () => {
      load();
      syncReminders();
    });
    const stopTodos = settings.showTodos ? subscribeToTodos(spaceId, load) : () => {};
    const stopWishes = settings.showWishes ? subscribeToWishes(spaceId, load) : () => {};
    return () => {
      stopEvents();
      stopTodos();
      stopWishes();
    };
  }, [spaceId, load, settings.showTodos, settings.showWishes]);

  const byDay = useMemo(() => groupByDay(entries ?? []), [entries]);

  function setView(next: CalendarView) {
    updateCalendarSettings({ view: next });
  }

  function move(diff: number) {
    if (view === 'month') {
      const next = new Date(year, month + diff, 1);
      // 今月に戻ったら今日を、ほかの月なら 1 日を選ぶ
      const isThisMonth = toDateKey(next).slice(0, 7) === today.slice(0, 7);
      setSelected(isThisMonth ? today : toDateKey(next));
    } else {
      setSelected(toDateKey(addDays(anchor, diff * (view === 'week' ? 7 : 1))));
    }
  }

  function openForm(date: string, time?: string) {
    router.push({
      pathname: '/space/[spaceId]/event-form',
      params: time ? { spaceId, date, time } : { spaceId, date },
    });
  }

  function pressMonthDay(key: string) {
    if (settings.monthTap === 'day') {
      setSelected(key);
      setView('day');
    } else {
      setSelected(key);
    }
  }

  function pressWeekDay(key: string) {
    setSelected(key);
    setView('day');
  }

  const title = (() => {
    if (view === 'month') return formatMonth(year, month);
    if (view === 'week') {
      const last = addDays(range.from, 6);
      const sameMonth = last.getMonth() === range.from.getMonth();
      return `${range.from.getMonth() + 1}月${range.from.getDate()}日〜${
        sameMonth ? '' : `${last.getMonth() + 1}月`
      }${last.getDate()}日`;
    }
    return `${anchor.getMonth() + 1}月${anchor.getDate()}日`;
  })();
  const dayHoliday = settings.showHolidays ? holidayNameByKey(selected) : null;
  const subtitle =
    view === 'day' ? `${year}年・${Weekdays[anchor.getDay()]}曜日${dayHoliday ? `・${dayHoliday}` : ''}` : null;
  const isCurrent =
    view === 'month'
      ? selected.slice(0, 7) === today.slice(0, 7) && (settings.monthTap === 'day' || selected === today)
      : view === 'week'
        ? toDateKey(startOfWeek(new Date(), settings.weekStart)) === fromKey
        : selected === today;

  const selectedItems = byDay.get(selected) ?? [];
  const unit = view === 'month' ? '月' : view === 'week' ? '週' : '日';

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <View style={styles.inner}>
        {/* 上の操作：前後・期間・今日・設定 */}
        <View style={styles.toolbar}>
          <IconButton name="chevron-back" label={`前の${unit}`} onPress={() => move(-1)} />
          <View style={styles.titleBox}>
            <AppText variant="title" numberOfLines={1} style={{ fontSize: 20 * Math.min(scale, 1.15) }}>
              {title}
            </AppText>
            {subtitle && (
              <AppText variant="small" color="textSecondary">
                {subtitle}
              </AppText>
            )}
          </View>
          <IconButton name="chevron-forward" label={`次の${unit}`} onPress={() => move(1)} />
          <View style={styles.toolbarRight}>
            {!isCurrent && (
              <Button title="今日" variant="ghost" compact onPress={() => setSelected(today)} />
            )}
            <IconButton
              name="options-outline"
              label="カレンダーの設定"
              onPress={() => router.push({ pathname: '/space/[spaceId]/calendar-settings', params: { spaceId } })}
            />
          </View>
        </View>

        <View style={styles.segment}>
          <SegmentedControl options={ViewOptions} value={view} onChange={setView} />
        </View>

        <ErrorText message={error} />
        {warning && (
          <AppText variant="small" color="textTertiary" style={styles.warning}>
            {warning}
          </AppText>
        )}

        {/* 表示の本体（残りの高さいっぱい） */}
        <View style={styles.flex} onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
          {/* 月の表示は縦に動かないよう、表を画面の高さにぴったり合わせる */}
          {view === 'month' && areaHeight > 0 && (
            <View style={styles.flex}>
              <MonthView
                year={year}
                month={month}
                today={today}
                selected={selected}
                byDay={byDay}
                settings={settings}
                height={settings.monthTap === 'list' ? Math.round(areaHeight * 0.62) : areaHeight}
                onPressDay={pressMonthDay}
                onLongPressDay={(key) => openForm(key)}
              />
              {settings.monthTap === 'list' && (
                <ScrollView style={styles.flex} contentContainerStyle={styles.dayList}>
                  <SectionTitle
                    icon="calendar-clear-outline"
                    title={`${formatDay(anchor)}${selected === today ? '・今日' : ''}${
                      dayHoliday ? `・${dayHoliday}` : ''
                    }`}
                  />
                  {entries !== null && selectedItems.length === 0 && (
                    <AppText color="textTertiary">この日の予定はありません。</AppText>
                  )}
                  {selectedItems.map((entry) => (
                    <EntryRow key={entry.key} entry={entry} spaceId={spaceId} scale={scale} />
                  ))}
                  <View style={styles.fabSpace} />
                </ScrollView>
              )}
            </View>
          )}

          {view !== 'month' && (
            <TimeGrid
              days={view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(range.from, i)) : [anchor]}
              today={today}
              selected={selected}
              byDay={byDay}
              settings={settings}
              onPressDay={view === 'week' ? pressWeekDay : undefined}
              onPressSlot={(date, hour) => openForm(date, `${String(hour).padStart(2, '0')}:00`)}
              onPressEntry={(entry) => openEntry(entry, spaceId)}
            />
          )}
        </View>
      </View>

      <AddButton label={`${formatDay(anchor)}に予定を追加`} onPress={() => openForm(selected)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inner: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.one,
    paddingTop: Spacing.one,
  },
  titleBox: { flexShrink: 1, alignItems: 'center', minWidth: 120 },
  toolbarRight: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: Spacing.one },
  segment: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  warning: { paddingHorizontal: Spacing.three },
  dayList: { gap: Spacing.two, padding: Spacing.three },
  fabSpace: { height: 64 },
});
