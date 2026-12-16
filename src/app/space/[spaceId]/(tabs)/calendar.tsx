import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EventRow } from '@/components/event-row';
import { AppText, Button, Card, ErrorText, IconButton, SectionTitle, Screen } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import {
  fetchMonth,
  fetchUpcoming,
  formatDay,
  formatMonth,
  fromDateKey,
  monthGrid,
  subscribeToSpaceEvents,
  toDateKey,
  Weekdays,
  type Occurrence,
} from '@/lib/events';
import { syncReminders } from '@/lib/reminders';
import { useSpace } from '@/lib/space-context';

/** カレンダーのタブ：月の表・選んだ日の予定・これからの予定 */
export default function CalendarTab() {
  const { spaceId } = useSpace();
  const today = toDateKey(new Date());
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selected, setSelected] = useState(today);
  const [occurrences, setOccurrences] = useState<Occurrence[] | null>(null);
  const [upcoming, setUpcoming] = useState<Occurrence[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [monthItems, nextItems] = await Promise.all([
        fetchMonth(spaceId, month.year, month.month),
        fetchUpcoming(spaceId, 5),
      ]);
      setOccurrences(monthItems);
      setUpcoming(nextItems);
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId, month]);

  useFocusEffect(
    useCallback(() => {
      load();
      // カレンダーを開いたら、この端末のリマインダーを予約し直す
      syncReminders();
    }, [load]),
  );

  // 友達が予定を変えたら、すぐ読み直す（リマインダーも作り直す）
  useEffect(
    () =>
      subscribeToSpaceEvents(spaceId, () => {
        load();
        syncReminders();
      }),
    [spaceId, load],
  );

  function moveMonth(diff: number) {
    const next = new Date(month.year, month.month + diff, 1);
    setMonth({ year: next.getFullYear(), month: next.getMonth() });
    // 今月に戻ったら今日を、ほかの月なら 1 日を選ぶ
    const isThisMonth = toDateKey(next).slice(0, 7) === today.slice(0, 7);
    setSelected(isThisMonth ? today : toDateKey(next));
  }

  function goToday() {
    const now = new Date();
    setMonth({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(today);
  }

  // 日ごとの予定（点を付ける・選んだ日の一覧に使う）
  const byDay = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const o of occurrences ?? []) map.set(o.dateKey, [...(map.get(o.dateKey) ?? []), o]);
    return map;
  }, [occurrences]);

  const selectedItems = byDay.get(selected) ?? [];
  const openForm = () =>
    router.push({ pathname: '/space/[spaceId]/event-form', params: { spaceId, date: selected } });

  return (
    <Screen>
      <Card style={styles.calendar}>
        <View style={styles.monthHeader}>
          <IconButton name="chevron-back" label="前の月" onPress={() => moveMonth(-1)} />
          <AppText variant="title" style={styles.monthTitle}>
            {formatMonth(month.year, month.month)}
          </AppText>
          <IconButton name="chevron-forward" label="次の月" onPress={() => moveMonth(1)} />
        </View>
        <MonthGrid
          year={month.year}
          month={month.month}
          today={today}
          selected={selected}
          byDay={byDay}
          onSelect={setSelected}
        />
        {selected !== today && (
          <View style={styles.todayButton}>
            <Button title="今日に戻る" icon="today-outline" variant="ghost" compact onPress={goToday} />
          </View>
        )}
      </Card>

      <ErrorText message={error} />

      <View style={styles.section}>
        <SectionTitle
          icon="calendar-clear-outline"
          title={`${formatDay(fromDateKey(selected))}${selected === today ? '・今日' : ''}`}
        />
        {occurrences !== null && selectedItems.length === 0 && (
          <AppText color="textTertiary">この日の予定はありません。</AppText>
        )}
        {selectedItems.map((o) => (
          <EventRow key={o.key} occurrence={o} />
        ))}
        <Button title="この日に予定を追加" icon="add" variant="secondary" onPress={openForm} />
      </View>

      <View style={styles.section}>
        <SectionTitle icon="time-outline" title="これからの予定・記念日" />
        {upcoming?.length === 0 && (
          <AppText color="textTertiary">
            予定はまだありません。誕生日や記念日を登録すると、ここに「あと◯日」が出ます。
          </AppText>
        )}
        {upcoming?.map((o) => (
          <EventRow key={o.key} occurrence={o} showDate />
        ))}
      </View>
    </Screen>
  );
}

/** 月の表（日曜はじまり） */
function MonthGrid({
  year,
  month,
  today,
  selected,
  byDay,
  onSelect,
}: {
  year: number;
  month: number;
  today: string;
  selected: string;
  byDay: Map<string, Occurrence[]>;
  onSelect: (key: string) => void;
}) {
  const theme = useTheme();
  const days = monthGrid(year, month);

  return (
    <View>
      <View style={styles.week}>
        {Weekdays.map((w, i) => (
          <View key={w} style={styles.cell}>
            <AppText variant="label" color={i === 0 ? 'danger' : i === 6 ? 'primary' : 'textTertiary'}>
              {w}
            </AppText>
          </View>
        ))}
      </View>
      <View style={styles.grid}>
        {days.map((day) => {
          const key = toDateKey(day);
          const inMonth = day.getMonth() === month;
          const isToday = key === today;
          const isSelected = key === selected;
          const items = byDay.get(key) ?? [];
          const label = `${day.getMonth() + 1}月${day.getDate()}日${items.length ? `、予定${items.length}件` : ''}`;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(key)}
              style={styles.cell}>
              <View
                style={[
                  styles.dayCircle,
                  isSelected && { backgroundColor: theme.primarySoft, borderColor: theme.primary },
                  isToday && { backgroundColor: theme.primary, borderColor: theme.primary },
                ]}>
                <AppText
                  variant={isToday || isSelected ? 'label' : 'body'}
                  color={isToday ? 'onPrimary' : inMonth ? (isSelected ? 'primary' : 'text') : 'textTertiary'}>
                  {day.getDate()}
                </AppText>
              </View>
              <View style={styles.dots}>
                {items.slice(0, 3).map((o) => (
                  <View
                    key={o.key}
                    style={[
                      styles.dot,
                      o.event.kind === 'anniversary'
                        ? { borderColor: theme.primary, borderWidth: 1.5 }
                        : { backgroundColor: inMonth ? theme.primary : theme.textTertiary },
                    ]}
                  />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: Spacing.two, paddingHorizontal: Spacing.two },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { flex: 1, textAlign: 'center' },
  week: { flexDirection: 'row' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: Spacing.one },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flexDirection: 'row', gap: 3, height: 6, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: Radius.pill },
  todayButton: { alignItems: 'center' },
  section: { gap: Spacing.two },
});
