/**
 * 日ごとの表示：日付の見出し、終日の予定、0 時〜24 時の時間の欄を並べ、予定を時刻の位置に置く
 */
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { PressableScale } from '@/components/motion';
import { AppText, Stamp } from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { type CalendarEntry, isTimedSingleDay } from '@/lib/calendar-entries';
import { type CalendarSettings, HourHeights, TextScale } from '@/lib/calendar-settings';
import { toDateKey, toTimeKey } from '@/lib/events';
import { holidayName } from '@/lib/holidays';

import { EntryPill, Tint, useDayColor, useEntryInk, WeekdaysEn } from './shared';

const GUTTER = 46;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
/** 終日の欄に並べる最大の数（それより多いときは「+◯」） */
const MAX_ALL_DAY = 3;

export function TimeGrid({
  days,
  today,
  byDay,
  settings,
  bottomInset,
  onPressSlot,
  onPressEntry,
}: {
  days: Date[];
  today: string;
  byDay: Map<string, CalendarEntry[]>;
  settings: CalendarSettings;
  /** 下に浮かぶボタンの分の余白 */
  bottomInset: number;
  /** 空いている時間を押したとき（その時刻で予定を作る） */
  onPressSlot: (dateKey: string, hour: number) => void;
  onPressEntry: (entry: CalendarEntry) => void;
}) {
  const theme = useTheme();
  const fonts = useFontNames();
  const ink = useEntryInk();
  const dayColor = useDayColor(settings);
  const scale = TextScale[settings.textSize];
  const hourHeight = Math.round(HourHeights[settings.hourHeight] * Math.max(1, scale));
  const many = days.length >= 4;
  const scrollRef = useRef<ScrollViewInstance>(null);

  // 最初に見せる時刻までスクロールする（日を変えても、同じ時刻の位置を保つ）
  useEffect(() => {
    const y = settings.dayStartHour * hourHeight;
    const timer = setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 0);
    return () => clearTimeout(timer);
  }, [settings.dayStartHour, hourHeight]);

  // 今の時刻の線（1 分ごとに動かす）
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const nowTop = (now.getHours() + now.getMinutes() / 60) * hourHeight;
  const showsToday = days.some((d) => toDateKey(d) === today);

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
  const allDayLimit = many ? MAX_ALL_DAY : 6;
  const labelSize = 11 * scale;
  const pillHeight = Math.round(17 * scale) + 2;

  return (
    <View style={styles.flex}>
      {/* 日付の見出し（7 日のときは上の週の帯で分かるので省く） */}
      {!many && (
        <View style={[styles.headRow, { borderColor: theme.border }]}>
          <View style={{ width: GUTTER }} />
          {columns.map(({ day, key }) => {
            const isToday = key === today;
            const holiday = settings.showHolidays ? holidayName(day) : null;
            const color = isToday ? theme.primary : dayColor(day);
            return (
              <View key={key} style={styles.headCell}>
                {/* 大きな日付（見出しの書体）と「12月・THU」 */}
                <View style={styles.headDate}>
                  <AppText
                    style={[
                      { fontFamily: fonts.display, fontSize: 24 * scale, lineHeight: 30 * scale, color: theme.text },
                      color ? { color } : null,
                    ]}>
                    {day.getDate()}
                  </AppText>
                  <View>
                    <AppText variant="small" color="textSecondary" style={{ fontSize: 10 * scale, lineHeight: 13 * scale }}>
                      {`${day.getMonth() + 1}月`}
                    </AppText>
                    <AppText
                      variant="meta"
                      style={[{ fontSize: 10 * scale, lineHeight: 13 * scale, color: theme.textSecondary }, color ? { color } : null]}>
                      {WeekdaysEn[day.getDay()]}
                    </AppText>
                  </View>
                  {isToday && <Stamp label="今日" size={30} />}
                </View>
                {holiday && (
                  <AppText variant="small" numberOfLines={1} style={{ color: color ?? theme.danger, fontSize: labelSize }}>
                    {holiday}
                  </AppText>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* 終日の予定・記念日・やりたいこと */}
      {hasAllDay && (
        <View style={[styles.allDayRow, { borderColor: theme.border }]}>
          <View style={[styles.gutterLabel, { width: GUTTER }]}>
            <AppText variant="small" color="textSecondary" style={{ fontSize: 10 * scale }}>
              終日
            </AppText>
          </View>
          {columns.map(({ key, allDay }) => {
            const shown = allDay.length > allDayLimit ? allDay.slice(0, allDayLimit - 1) : allDay;
            const hidden = allDay.length - shown.length;
            return (
              <View key={key} style={styles.allDayCell}>
                {shown.map((entry) => (
                  <PressableScale
                    key={entry.key}
                    accessibilityRole="button"
                    accessibilityLabel={entry.title}
                    onPress={() => onPressEntry(entry)}>
                    <EntryPill entry={entry} scale={scale} height={pillHeight} showTime={false} />
                  </PressableScale>
                ))}
                {hidden > 0 && (
                  <AppText variant="small" color="textSecondary" style={styles.center}>
                    +{hidden}
                  </AppText>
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
        <View style={[styles.hoursRow, { height: hourHeight * 24 + Spacing.three + bottomInset }]}>
          <View style={{ width: GUTTER }}>
            {HOURS.map((h) => (
              <View key={h} style={{ height: hourHeight }}>
                <AppText
                  variant="meta"
                  color="textSecondary"
                  style={[
                    styles.hourLabel,
                    { fontSize: 9 * scale, lineHeight: 12 * scale, top: -6 * scale, letterSpacing: 0 },
                    // 今の時刻の札と重なる時刻は隠す
                    showsToday && Math.abs(h * hourHeight - nowTop) < 12 * scale && styles.hiddenLabel,
                  ]}>
                  {`${h}:00`}
                </AppText>
              </View>
            ))}
            {showsToday && (
              <View style={[styles.nowBadge, { top: nowTop - 9 * scale, backgroundColor: theme.primary }]}>
                <AppText variant="meta" style={{ color: theme.onPrimary, fontSize: 10 * scale, lineHeight: 16 * scale, letterSpacing: 0 }}>
                  {toTimeKey(now)}
                </AppText>
              </View>
            )}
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

              {/* 今の時刻の線（今日の列は濃く、ほかの列はうすく） */}
              {showsToday && (
                <View
                  pointerEvents="none"
                  style={[styles.nowLine, { top: nowTop, backgroundColor: theme.primary, opacity: key === today ? 1 : 0.35 }]}
                />
              )}

              {timed.map(({ entry, lane, lanes }) => {
                const startMin = entry.start.getHours() * 60 + entry.start.getMinutes();
                const endMin = entry.end ? Math.max(startMin + 30, minutesOf(entry.end, entry.start)) : startMin + 60;
                const top = (startMin / 60) * hourHeight;
                const blockHeight = Math.max(((endMin - startMin) / 60) * hourHeight - 2, 20);
                const showTime = blockHeight >= 38 * scale;
                const fontSize = (many ? 10 : 12) * scale;
                const color = ink(entry.color);
                return (
                  <PressableScale
                    key={entry.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${toTimeKey(entry.start)} ${entry.title}`}
                    onPress={() => onPressEntry(entry)}
                    scaleTo={0.96}
                    style={[
                      styles.block,
                      // 重なる予定：列が少ないときは横に並べ、多いとき（せまいとき）は少しずらして重ねる
                      many
                        ? { top, height: blockHeight, left: `${(lane / lanes) * 50}%`, right: 0 }
                        : { top, height: blockHeight, left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` },
                    ]}>
                    <View style={[styles.blockInner, { backgroundColor: theme.surface, borderColor: entry.color }]}>
                      <Tint color={entry.color} opacity={0.22} />
                      <View style={styles.blockText}>
                        <AppText
                          variant="label"
                          numberOfLines={showTime ? 3 : 1}
                          style={{ fontSize, lineHeight: fontSize * 1.3, color }}>
                          {entry.title}
                        </AppText>
                        {showTime && (
                          <View style={styles.timeRow}>
                            <AppText
                              numberOfLines={1}
                              style={{ fontFamily: fonts.mono, fontSize: fontSize * 0.85, lineHeight: fontSize * 1.2, color }}>
                              {entry.end ? `${toTimeKey(entry.start)}〜${toTimeKey(entry.end)}` : toTimeKey(entry.start)}
                            </AppText>
                          </View>
                        )}
                      </View>
                    </View>
                  </PressableScale>
                );
              })}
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
  headRow: { flexDirection: 'row', paddingVertical: Spacing.one, borderTopWidth: StyleSheet.hairlineWidth },
  headDate: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  headCell: { flex: 1, minWidth: 0, alignItems: 'center' },
  allDayRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 3 },
  gutterLabel: { alignItems: 'center', paddingTop: 2 },
  allDayCell: { flex: 1, minWidth: 0, gap: 2, paddingHorizontal: 1.5 },
  hoursRow: { flexDirection: 'row', paddingTop: Spacing.two },
  hourLabel: { position: 'absolute', right: 6 },
  hiddenLabel: { opacity: 0 },
  nowBadge: {
    position: 'absolute',
    right: 2,
    paddingHorizontal: 5,
    borderRadius: Radius.pill,
  },
  dayColumn: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  hourCell: { borderTopWidth: StyleSheet.hairlineWidth },
  block: { position: 'absolute', paddingHorizontal: 1.5, paddingTop: 1 },
  blockInner: { borderRadius: Radius.small, flex: 1, overflow: 'hidden', flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth },
  blockText: { flex: 1, paddingHorizontal: 4, paddingVertical: 2, gap: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  nowLine: { position: 'absolute', left: 0, right: 0, height: 1.5 },
});
