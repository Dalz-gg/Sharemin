/**
 * 週・日の表示：上に終日の予定、下に 0 時〜24 時の時間の欄を並べ、予定を時刻の位置に置く
 */
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CalendarEntry, isTimedSingleDay } from '@/lib/calendar-entries';
import { type CalendarSettings, HourHeights, TextScale } from '@/lib/calendar-settings';
import { toDateKey, toTimeKey, Weekdays } from '@/lib/events';
import { holidayName } from '@/lib/holidays';

import { EntryChip, Tint, useDayColor } from './shared';

const GUTTER = 44;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
/** 週の表示で、終日の欄に並べる最大の数 */
const MAX_ALL_DAY = 3;

export function TimeGrid({
  days,
  today,
  selected,
  byDay,
  settings,
  onPressDay,
  onPressSlot,
  onPressEntry,
}: {
  days: Date[];
  today: string;
  selected: string;
  byDay: Map<string, CalendarEntry[]>;
  settings: CalendarSettings;
  /** 日付の見出しを押したとき（週の表示から日の表示へ） */
  onPressDay?: (dateKey: string) => void;
  /** 空いている時間を押したとき（その時刻で予定を作る） */
  onPressSlot: (dateKey: string, hour: number) => void;
  onPressEntry: (entry: CalendarEntry) => void;
}) {
  const theme = useTheme();
  const dayColor = useDayColor(settings);
  const scale = TextScale[settings.textSize];
  const hourHeight = Math.round(HourHeights[settings.hourHeight] * Math.max(1, scale));
  const isWeek = days.length > 1;
  const scrollRef = useRef<ScrollViewInstance>(null);

  // 最初に見せる時刻までスクロールする
  const firstKey = toDateKey(days[0]);
  useEffect(() => {
    const y = settings.dayStartHour * hourHeight;
    const timer = setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 0);
    return () => clearTimeout(timer);
  }, [firstKey, settings.dayStartHour, hourHeight]);

  // 今の時刻の線（1 分ごとに動かす）
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const nowTop = (now.getHours() + now.getMinutes() / 60) * hourHeight;

  const columns = days.map((day) => {
    const key = toDateKey(day);
    const items = byDay.get(key) ?? [];
    return {
      day,
      key,
      allDay: items.filter((e) => !isTimedSingleDay(e)),
      timed: layoutTimed(items.filter(isTimedSingleDay)),
    };
  });
  const hasAllDay = columns.some((c) => c.allDay.length > 0);
  const labelSize = 11 * scale;

  return (
    <View style={styles.flex}>
      {/* 日付の見出し（日の表示では、上のタイトルに日付が出るので省く） */}
      {isWeek && (
      <View style={[styles.headRow, { borderColor: theme.border }]}>
        <View style={{ width: GUTTER }} />
        {columns.map(({ day, key }) => {
          const color = dayColor(day);
          const isToday = key === today;
          const holiday = settings.showHolidays ? holidayName(day) : null;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`${day.getMonth() + 1}月${day.getDate()}日${holiday ? `、${holiday}` : ''}`}
              disabled={!onPressDay}
              onPress={() => onPressDay?.(key)}
              style={[styles.headCell, isWeek && key === selected && { backgroundColor: theme.primarySoft }]}>
              <AppText
                variant="small"
                color="textTertiary"
                style={[{ fontSize: labelSize, lineHeight: labelSize * 1.4 }, color ? { color } : null]}>
                {Weekdays[day.getDay()]}
              </AppText>
              <View
                style={[
                  styles.headDate,
                  { width: 30 * scale, height: 30 * scale },
                  isToday && { backgroundColor: theme.primary },
                ]}>
                <AppText
                  variant="heading"
                  style={[
                    { fontSize: 16 * scale, lineHeight: 22 * scale, color: theme.text },
                    color ? { color } : null,
                    isToday && { color: theme.onPrimary },
                  ]}>
                  {day.getDate()}
                </AppText>
              </View>
              {!isWeek && holiday && (
                <AppText variant="small" style={{ color: color ?? theme.danger, fontSize: labelSize }}>
                  {holiday}
                </AppText>
              )}
            </Pressable>
          );
        })}
      </View>
      )}

      {/* 終日の予定・記念日・TODO */}
      {hasAllDay && (
        <View style={[styles.allDayRow, { borderColor: theme.border }]}>
          <View style={[styles.gutterLabel, { width: GUTTER }]}>
            <AppText variant="small" color="textTertiary" style={{ fontSize: 10 * scale }}>
              終日
            </AppText>
          </View>
          {columns.map(({ key, allDay }) => {
            const limit = isWeek ? MAX_ALL_DAY : allDay.length;
            const shown = allDay.length > limit ? allDay.slice(0, limit - 1) : allDay;
            const hidden = allDay.length - shown.length;
            return (
              <View key={key} style={[styles.allDayCell, { borderColor: theme.border }]}>
                {shown.map((entry) => (
                  <Pressable
                    key={entry.key}
                    accessibilityRole="button"
                    accessibilityLabel={entry.title}
                    onPress={() => onPressEntry(entry)}>
                    <EntryChip entry={entry} scale={isWeek ? scale : scale * 1.2} />
                  </Pressable>
                ))}
                {hidden > 0 && (
                  <Pressable onPress={() => onPressDay?.(key)} accessibilityRole="button">
                    <AppText variant="small" color="textSecondary" style={styles.center}>
                      +{hidden}
                    </AppText>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* 0 時〜24 時 */}
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentOffset={Platform.OS === 'ios' ? { x: 0, y: settings.dayStartHour * hourHeight } : undefined}>
        <View style={[styles.hoursRow, { height: hourHeight * 24 + Spacing.three }]}>
          <View style={{ width: GUTTER }}>
            {HOURS.map((h) => (
              <View key={h} style={{ height: hourHeight }}>
                {h > 0 && (
                  <AppText
                    variant="small"
                    color="textTertiary"
                    style={[styles.hourLabel, { fontSize: 10 * scale, lineHeight: 12 * scale, top: -6 * scale }]}>
                    {`${h}:00`}
                  </AppText>
                )}
              </View>
            ))}
          </View>

          {columns.map(({ key, timed }) => (
            <View key={key} style={[styles.dayColumn, { borderColor: theme.border }]}>
              {HOURS.map((h) => (
                <Pressable
                  key={h}
                  accessibilityRole="button"
                  accessibilityLabel={`${h}時に予定を追加`}
                  onPress={() => onPressSlot(key, h)}
                  style={({ pressed }) => [
                    { height: hourHeight, borderColor: theme.border },
                    styles.hourCell,
                    pressed && { backgroundColor: theme.surfaceMuted },
                  ]}
                />
              ))}

              {timed.map(({ entry, lane, lanes }) => {
                const startMin = entry.start.getHours() * 60 + entry.start.getMinutes();
                const endMin = entry.end ? Math.max(startMin + 30, minutesOf(entry.end, entry.start)) : startMin + 60;
                const top = (startMin / 60) * hourHeight;
                const blockHeight = Math.max(((endMin - startMin) / 60) * hourHeight - 2, 18);
                const showTime = blockHeight >= 34 * scale;
                const fontSize = (isWeek ? 10 : 12) * scale;
                return (
                  <Pressable
                    key={entry.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${toTimeKey(entry.start)} ${entry.title}`}
                    onPress={() => onPressEntry(entry)}
                    style={[
                      styles.block,
                      {
                        top,
                        height: blockHeight,
                        left: `${(lane / lanes) * 100}%`,
                        width: `${100 / lanes}%`,
                      },
                    ]}>
                    <View style={[styles.blockInner, { backgroundColor: theme.surface }]}>
                      <Tint color={entry.color} opacity={0.22} />
                      <View style={[styles.blockBar, { backgroundColor: entry.color }]} />
                      <View style={styles.blockText}>
                        <AppText
                          variant="label"
                          numberOfLines={showTime ? 2 : 1}
                          style={{ fontSize, lineHeight: fontSize * 1.3, color: theme.text }}>
                          {entry.title}
                        </AppText>
                        {showTime && (
                          <AppText
                            variant="small"
                            color="textSecondary"
                            numberOfLines={1}
                            style={{ fontSize: fontSize * 0.9, lineHeight: fontSize * 1.2 }}>
                            {entry.end ? `${toTimeKey(entry.start)}〜${toTimeKey(entry.end)}` : toTimeKey(entry.start)}
                          </AppText>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              })}

              {key === today && (
                <View pointerEvents="none" style={[styles.nowLine, { top: nowTop, backgroundColor: theme.danger }]}>
                  <View style={[styles.nowDot, { backgroundColor: theme.danger }]} />
                </View>
              )}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** その日の 0:00 からの分（日をまたぐときは 24:00 で止める） */
function minutesOf(end: Date, start: Date): number {
  if (toDateKey(end) !== toDateKey(start)) return 24 * 60;
  return end.getHours() * 60 + end.getMinutes();
}

/** 重なる予定を横に並べるための、列の割り当て */
function layoutTimed(entries: CalendarEntry[]) {
  const sorted = [...entries].sort((a, b) => a.start.getTime() - b.start.getTime());
  const endOf = (e: CalendarEntry) => (e.end && e.end > e.start ? e.end.getTime() : e.start.getTime() + 3_600_000);

  const result: { entry: CalendarEntry; lane: number; lanes: number }[] = [];
  let cluster: { entry: CalendarEntry; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = 0;

  const flush = () => {
    const lanes = laneEnds.length;
    for (const item of cluster) result.push({ ...item, lanes });
    cluster = [];
    laneEnds = [];
  };

  for (const entry of sorted) {
    const start = entry.start.getTime();
    if (cluster.length && start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = endOf(entry);
    clusterEnd = Math.max(clusterEnd, endOf(entry));
    cluster.push({ entry, lane });
  }
  flush();
  return result;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  headRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: Spacing.one },
  headCell: { flex: 1, alignItems: 'center', gap: 1, paddingVertical: 2, borderRadius: Radius.small },
  headDate: { alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  allDayRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 3 },
  gutterLabel: { alignItems: 'center', paddingTop: 2 },
  allDayCell: { flex: 1, gap: 2, paddingHorizontal: 1 },
  hoursRow: { flexDirection: 'row', paddingTop: Spacing.two },
  hourLabel: { position: 'absolute', right: 6 },
  dayColumn: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth },
  hourCell: { borderTopWidth: StyleSheet.hairlineWidth },
  block: { position: 'absolute', paddingHorizontal: 1, paddingTop: 1 },
  blockInner: { flex: 1, borderRadius: 5, overflow: 'hidden', flexDirection: 'row' },
  blockBar: { width: 3 },
  blockText: { flex: 1, paddingHorizontal: 3, paddingVertical: 1 },
  nowLine: { position: 'absolute', left: 0, right: 0, height: 2 },
  nowDot: { position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: Radius.pill },
});
