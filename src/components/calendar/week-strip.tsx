/**
 * 日ごとの表示の上に出す、1 週間の日付の帯
 * 表示している日をうすい帯で囲み、選んでいる日を丸で示す。押すとその日へ動く。
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { type CalendarSettings, TextScale } from '@/lib/calendar-settings';
import { addDays, startOfWeek, toDateKey } from '@/lib/events';

import { useDayColor, useWeekdayColor, WeekdaysEn } from './shared';

export function WeekStrip({
  selected,
  visibleKeys,
  today,
  settings,
  onSelect,
}: {
  selected: Date;
  /** 下の時間の欄に出している日 */
  visibleKeys: string[];
  today: string;
  settings: CalendarSettings;
  onSelect: (dateKey: string) => void;
}) {
  const theme = useTheme();
  const fonts = useFontNames();
  const dayColor = useDayColor(settings);
  const weekdayColor = useWeekdayColor(settings);
  const scale = TextScale[settings.textSize];
  const start = startOfWeek(selected, settings.weekStart);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const selectedKey = toDateKey(selected);
  const size = Math.round(34 * Math.min(scale, 1.15));

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {days.map((day) => {
          const color = weekdayColor(day.getDay());
          return (
            <View key={day.getDay()} style={styles.cell}>
              <AppText
                variant="meta"
                color="textSecondary"
                style={[{ fontSize: 9 * scale, lineHeight: 14 * scale }, color ? { color } : null]}>
                {WeekdaysEn[day.getDay()]}
              </AppText>
            </View>
          );
        })}
      </View>
      <View style={styles.row}>
        {days.map((day) => {
          const key = toDateKey(day);
          const visible = visibleKeys.includes(key);
          const isSelected = key === selectedKey;
          const isToday = key === today;
          const color = isToday ? theme.primary : dayColor(day);
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`${day.getMonth() + 1}月${day.getDate()}日`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(key)}
              style={styles.cell}>
              {/* 表示している日は蛍光ペンの帯 */}
              {visible && visibleKeys.length > 1 && (
                <View style={[styles.band, { height: size * 0.62, backgroundColor: theme.marker }]} />
              )}
              {/* 選んでいる日は墨の枠、今日は朱の枠 */}
              <View
                style={[
                  styles.box,
                  { width: size, height: size },
                  (isSelected || isToday) && { borderWidth: 1.5, borderColor: isToday ? theme.primary : theme.border },
                ]}>
                <AppText
                  style={[
                    { fontFamily: fonts.display, fontSize: 18 * scale, lineHeight: 24 * scale, color: theme.text },
                    color ? { color } : null,
                  ]}>
                  {day.getDate()}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: Spacing.one, gap: 2, paddingBottom: Spacing.two },
  row: { flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', left: 0, right: 0, bottom: 3 },
  box: { alignItems: 'center', justifyContent: 'center' },
});
