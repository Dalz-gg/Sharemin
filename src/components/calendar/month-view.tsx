/**
 * 月の表示：大きな日付の数字と、その下に予定の札を並べる
 * - 何日かにまたがる予定は、横に伸びる帯で出す
 * - 時刻つきの予定は、名前と時刻の 2 行で出す（場所が足りないときは 1 行）
 * - ほかの月の日は空けておく
 * 表は渡された高さにぴったり収め、縦にはスクロールしません。
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CalendarEntry, entryDayKeys } from '@/lib/calendar-entries';
import { type CalendarSettings, TextScale } from '@/lib/calendar-settings';
import { monthGrid, toDateKey, weekdayOrder, Weekdays } from '@/lib/events';
import { holidayName } from '@/lib/holidays';

import { EntryPill, useDayColor, useWeekdayColor } from './shared';

const WEEKDAY_ROW = 22;

type Placed =
  | { type: 'entry'; entry: CalendarEntry; start: number; span: number; lane: number; lanes: number }
  | { type: 'holiday'; name: string; color: string; start: number; lane: number };

export function MonthView({
  year,
  month,
  today,
  selected,
  entries,
  settings,
  height,
  showSelection,
  onPressDay,
  onLongPressDay,
}: {
  year: number;
  month: number;
  today: string;
  selected: string;
  /** その月の表に入る予定（日ごとに分ける前のもの） */
  entries: CalendarEntry[];
  settings: CalendarSettings;
  /** 表の高さ（曜日の見出しを含む） */
  height: number;
  /** 選んだ日に丸を付ける（下に一覧を出すとき） */
  showSelection: boolean;
  onPressDay: (dateKey: string) => void;
  onLongPressDay: (dateKey: string) => void;
}) {
  const theme = useTheme();
  const dayColor = useDayColor(settings);
  const weekdayColor = useWeekdayColor(settings);
  const scale = TextScale[settings.textSize];

  const days = monthGrid(year, month, settings.weekStart);
  // 7 日ずつの行に分ける（% の幅で折り返すと、iPhone で端数がたまって 1 マスずれることがあるため）
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const rowHeight = Math.max(48, Math.floor((height - WEEKDAY_ROW) / weeks.length));

  const dateSize = Math.round(19 * scale);
  const dateRow = Math.round(dateSize * 1.75);
  const laneHeight = Math.round(17 * scale) + 2;
  const lanes = Math.max(0, Math.floor((rowHeight - dateRow - 4) / laneHeight));

  // 予定の key → その予定が出る日
  const dayKeysOf = new Map(entries.map((e) => [e.key, new Set(entryDayKeys(e))]));

  return (
    <View>
      <View style={styles.weekdays}>
        {weekdayOrder(settings.weekStart).map((w) => {
          const color = weekdayColor(w);
          return (
            <View key={w} style={styles.flexCell}>
              <AppText
                variant="small"
                color="textSecondary"
                style={[{ fontSize: 11 * scale, lineHeight: 15 * scale }, color ? { color } : null]}>
                {Weekdays[w]}
              </AppText>
            </View>
          );
        })}
      </View>

      {weeks.map((week) => {
        const keys = week.map(toDateKey);
        const inMonth = week.map((d) => d.getMonth() === month);
        const placed = layoutWeek(week, keys, inMonth, entries, dayKeysOf, lanes, settings, theme.danger);
        const firstIn = inMonth.indexOf(true);
        const lastIn = inMonth.lastIndexOf(true);

        return (
          <View key={keys[0]} style={{ height: rowHeight }}>
            {/* 週の上の線（その月の日の上だけ） */}
            <View
              style={[
                styles.line,
                {
                  backgroundColor: theme.border,
                  left: `${(firstIn / 7) * 100}%`,
                  right: `${((6 - lastIn) / 7) * 100}%`,
                },
              ]}
            />

            {/* 押せる日のマスと、日付の数字 */}
            <View style={styles.week}>
              {week.map((day, col) => {
                if (!inMonth[col]) return <View key={keys[col]} style={styles.flexCell} />;
                const key = keys[col];
                const isToday = key === today;
                const isSelected = showSelection && key === selected;
                const color = dayColor(day);
                const hidden = placed.hidden[col];
                const holiday = settings.showHolidays ? holidayName(day) : null;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={`${day.getMonth() + 1}月${day.getDate()}日${holiday ? `、${holiday}` : ''}${
                      placed.count[col] ? `、予定${placed.count[col]}件` : ''
                    }`}
                    onPress={() => onPressDay(key)}
                    onLongPress={() => onLongPressDay(key)}
                    style={({ pressed }) => [styles.flexCell, styles.cell, pressed && { backgroundColor: theme.surfaceMuted }]}>
                    <View style={[styles.dateRow, { height: dateRow }]}>
                      <View
                        style={[
                          styles.dateCircle,
                          { width: dateRow - 4, height: dateRow - 4 },
                          isToday && { backgroundColor: theme.danger },
                          isSelected && !isToday && { backgroundColor: theme.text },
                        ]}>
                        <AppText
                          variant="heading"
                          style={[
                            { fontSize: dateSize, lineHeight: Math.round(dateSize * 1.25), color: theme.text },
                            color ? { color } : null,
                            (isToday || isSelected) && { color: theme.background },
                          ]}>
                          {day.getDate()}
                        </AppText>
                      </View>
                    </View>
                    {hidden > 0 && (
                      <AppText
                        variant="small"
                        color="textTertiary"
                        style={[styles.more, { fontSize: 10 * scale, lineHeight: 12 * scale }]}>
                        +{hidden}
                      </AppText>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* 予定の札（押すと、その日を開く） */}
            {placed.items.map((item) => {
              const top = dateRow + item.lane * laneHeight;
              if (item.type === 'holiday') {
                return (
                  <View
                    key={`h:${item.start}`}
                    pointerEvents="none"
                    style={[styles.item, { top, height: laneHeight - 2, left: `${(item.start / 7) * 100}%`, width: `${100 / 7}%` }]}>
                    <AppText
                      variant="label"
                      numberOfLines={1}
                      ellipsizeMode="clip"
                      style={{ color: item.color, fontSize: 10 * scale, lineHeight: laneHeight - 2, textAlign: 'center' }}>
                      {item.name}
                    </AppText>
                  </View>
                );
              }
              const { entry, start, span } = item;
              const keysOfEntry = dayKeysOf.get(entry.key);
              return (
                <View
                  key={`${entry.key}:${keys[0]}`}
                  pointerEvents="none"
                  style={[
                    styles.item,
                    {
                      top,
                      height: item.lanes * laneHeight - 2,
                      left: `${(start / 7) * 100}%`,
                      width: `${(span / 7) * 100}%`,
                    },
                  ]}>
                  <EntryPill
                    entry={entry}
                    scale={scale}
                    height={item.lanes * laneHeight - 2}
                    showTime={item.lanes > 1}
                    // 前の週・次の週から続く帯は、端を四角くする
                    roundLeft={!keysOfEntry?.has(toDateKey(addDay(week[start], -1)))}
                    roundRight={!keysOfEntry?.has(toDateKey(addDay(week[start + span - 1], 1)))}
                  />
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

function addDay(date: Date, diff: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + diff);
}

/**
 * 1 週間分の札の置き場所を決める
 * 上の段から順に、空いているところへ置く。置けなかった数は hidden に数える
 */
function layoutWeek(
  week: Date[],
  keys: string[],
  inMonth: boolean[],
  entries: CalendarEntry[],
  dayKeysOf: Map<string, Set<string>>,
  lanes: number,
  settings: CalendarSettings,
  holidayColor: string,
) {
  const used: boolean[][] = Array.from({ length: lanes }, () => Array(7).fill(false));
  const items: Placed[] = [];
  const hidden = Array(7).fill(0);
  const count = Array(7).fill(0);

  const fits = (lane: number, height: number, start: number, span: number) => {
    if (lane + height > lanes) return false;
    for (let l = lane; l < lane + height; l++) {
      for (let c = start; c < start + span; c++) if (used[l][c]) return false;
    }
    return true;
  };
  const take = (lane: number, height: number, start: number, span: number) => {
    for (let l = lane; l < lane + height; l++) for (let c = start; c < start + span; c++) used[l][c] = true;
  };

  // 祝日の名前は、いちばん上の段
  if (settings.showHolidays && lanes > 1) {
    week.forEach((day, col) => {
      const name = inMonth[col] ? holidayName(day) : null;
      if (!name) return;
      take(0, 1, col, 1);
      items.push({ type: 'holiday', name, color: holidayColor, start: col, lane: 0 });
    });
  }

  for (const entry of entries) {
    const days = dayKeysOf.get(entry.key);
    if (!days) continue;
    const cols = keys.map((k, i) => (inMonth[i] && days.has(k) ? i : -1)).filter((i) => i >= 0);
    if (cols.length === 0) continue;
    const start = cols[0];
    const span = cols[cols.length - 1] - start + 1;
    for (const c of cols) count[c]++;
    // 時刻つきの 1 日だけの予定は、場所があれば 2 段使って時刻も出す
    const tall = span === 1 && !entry.allDay && lanes >= 4 ? 2 : 1;

    let placedLane = -1;
    for (const height of tall === 2 ? [2, 1] : [1]) {
      for (let lane = 0; lane < lanes; lane++) {
        if (fits(lane, height, start, span)) {
          take(lane, height, start, span);
          items.push({ type: 'entry', entry, start, span, lane, lanes: height });
          placedLane = lane;
          break;
        }
      }
      if (placedLane >= 0) break;
    }
    if (placedLane < 0) for (const c of cols) hidden[c]++;
  }

  return { items, hidden, count };
}

const styles = StyleSheet.create({
  weekdays: { flexDirection: 'row', height: WEEKDAY_ROW, alignItems: 'center' },
  week: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  flexCell: { flex: 1, minWidth: 0, alignItems: 'center' },
  cell: { borderRadius: Radius.small },
  line: { position: 'absolute', top: 0, height: StyleSheet.hairlineWidth },
  dateRow: { alignItems: 'center', justifyContent: 'center' },
  dateCircle: { alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  more: { position: 'absolute', right: 3, top: 2 },
  item: { position: 'absolute', paddingHorizontal: 1.5 },
});
