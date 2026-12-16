/**
 * 月の表示：画面の高さいっぱいに表を広げ、日付のマスの中に予定の名前を並べる
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CalendarEntry } from '@/lib/calendar-entries';
import { type CalendarSettings, TextScale } from '@/lib/calendar-settings';
import { monthGrid, toDateKey, weekdayOrder, Weekdays } from '@/lib/events';
import { holidayName } from '@/lib/holidays';

import { EntryChip, useDayColor, useWeekdayColor } from './shared';

const HEADER_HEIGHT = 26;

export function MonthView({
  year,
  month,
  today,
  selected,
  byDay,
  settings,
  height,
  onPressDay,
  onLongPressDay,
}: {
  year: number;
  month: number;
  today: string;
  selected: string;
  byDay: Map<string, CalendarEntry[]>;
  settings: CalendarSettings;
  /** 表の高さ（曜日の見出しを含む） */
  height: number;
  onPressDay: (dateKey: string) => void;
  onLongPressDay: (dateKey: string) => void;
}) {
  const theme = useTheme();
  const dayColor = useDayColor(settings);
  const weekdayColor = useWeekdayColor(settings);
  const scale = TextScale[settings.textSize];

  const days = monthGrid(year, month, settings.weekStart);
  const rows = days.length / 7;
  // 画面に収まるよう、残りの高さを週の数で等しく分ける（縦にスクロールしない）
  const rowHeight = Math.max(40, Math.floor((height - HEADER_HEIGHT) / rows));
  // 7 日ずつの行に分ける（% の幅で折り返すと、iPhone で端数がたまって 1 マスずれることがあるため）
  const weeks = Array.from({ length: rows }, (_, i) => days.slice(i * 7, i * 7 + 7));

  const dateSize = Math.round(13 * scale);
  const dateBox = Math.round(dateSize * 1.75);
  const chipHeight = Math.round(Math.round(10 * scale) * 1.5) + 2;
  // マスに入る札の数（日付の下の残りの高さから決める）
  const slots = Math.max(1, Math.floor((rowHeight - dateBox - 6) / chipHeight));

  return (
    <View>
      <View style={[styles.header, { borderColor: theme.border }]}>
        {weekdayOrder(settings.weekStart).map((w) => {
          const color = weekdayColor(w);
          return (
            <View key={w} style={styles.headerCell}>
              <AppText
                variant="label"
                color="textTertiary"
                style={[{ fontSize: 12 * scale, lineHeight: 16 * scale }, color ? { color } : null]}>
                {Weekdays[w]}
              </AppText>
            </View>
          );
        })}
      </View>

      {weeks.map((week) => (
      <View key={toDateKey(week[0])} style={styles.week}>
        {week.map((day) => {
          const key = toDateKey(day);
          const inMonth = day.getMonth() === month;
          const isToday = key === today;
          const isSelected = key === selected;
          const items = byDay.get(key) ?? [];
          const holiday = settings.showHolidays ? holidayName(day) : null;
          const color = dayColor(day);

          // 祝日の名前も 1 行使う
          const available = holiday ? slots - 1 : slots;
          const overflow = items.length > available;
          const shown = overflow ? items.slice(0, Math.max(0, available - 1)) : items;
          const hidden = items.length - shown.length;

          const label = `${day.getMonth() + 1}月${day.getDate()}日${holiday ? `、${holiday}` : ''}${
            items.length ? `、予定${items.length}件` : ''
          }`;

          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onPressDay(key)}
              onLongPress={() => onLongPressDay(key)}
              style={({ pressed }) => [
                styles.cell,
                {
                  height: rowHeight,
                  borderColor: theme.border,
                  backgroundColor: isSelected ? theme.primarySoft : pressed ? theme.surfaceMuted : 'transparent',
                },
              ]}>
              <View style={[styles.cellInner, !inMonth && styles.outside]}>
                <View
                  style={[
                    styles.date,
                    { width: dateBox, height: dateBox },
                    isToday && { backgroundColor: theme.primary },
                  ]}>
                  <AppText
                    variant={isToday ? 'label' : 'body'}
                    style={[
                      { fontSize: dateSize, lineHeight: Math.round(dateSize * 1.3), color: theme.text },
                      color ? { color } : null,
                      isToday && { color: theme.onPrimary },
                    ]}>
                    {day.getDate()}
                  </AppText>
                </View>
                {holiday && (
                  <AppText
                    numberOfLines={1}
                    style={[
                      styles.holiday,
                      { color: color ?? theme.danger, fontSize: 9 * scale, lineHeight: chipHeight },
                    ]}>
                    {holiday}
                  </AppText>
                )}
                <View style={styles.chips}>
                  {shown.map((entry) => (
                    <EntryChip key={entry.key} entry={entry} scale={scale} />
                  ))}
                  {hidden > 0 && (
                    <AppText
                      variant="small"
                      color="textSecondary"
                      style={[styles.more, { fontSize: 10 * scale, lineHeight: chipHeight - 2 }]}>
                      +{hidden}
                    </AppText>
                  )}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', height: HEADER_HEIGHT, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  headerCell: { flex: 1, alignItems: 'center' },
  week: { flexDirection: 'row' },
  cell: {
    flex: 1,
    minWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cellInner: { flex: 1, paddingTop: 2 },
  outside: { opacity: 0.4 },
  date: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  holiday: { textAlign: 'center', paddingHorizontal: 1 },
  chips: { gap: 2 },
  more: { textAlign: 'center' },
});
