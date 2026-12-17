/**
 * 日ごとの表示の上に出す、1 週間の日付の帯
 * 表示している日をうすい帯で囲み、選んでいる日を丸で示す。押すとその日へ動く。
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type CalendarSettings, TextScale } from '@/lib/calendar-settings';
import { addDays, startOfWeek, toDateKey, Weekdays } from '@/lib/events';

import { useDayColor, useWeekdayColor } from './shared';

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
                variant="small"
                color="textSecondary"
                style={[{ fontSize: 10 * scale, lineHeight: 14 * scale }, color ? { color } : null]}>
                {Weekdays[day.getDay()]}
              </AppText>
            </View>
          );
        })}
      </View>
      <View style={styles.row}>
        {days.map((day, i) => {
          const key = toDateKey(day);
          const visible = visibleKeys.includes(key);
          const isSelected = key === selectedKey;
          const isToday = key === today;
          const prevVisible = i > 0 && visibleKeys.includes(toDateKey(days[i - 1]));
          const nextVisible = i < 6 && visibleKeys.includes(toDateKey(days[i + 1]));
          const color = isToday ? theme.danger : dayColor(day);
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`${day.getMonth() + 1}月${day.getDate()}日`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(key)}
              style={styles.cell}>
              {/* 表示している日のうすい帯（つながっている日は角を丸めない） */}
              {visible && visibleKeys.length > 1 && (
                <View
                  style={[
                    styles.band,
                    {
                      height: size,
                      backgroundColor: theme.surfaceMuted,
                      borderTopLeftRadius: prevVisible ? 0 : Radius.pill,
                      borderBottomLeftRadius: prevVisible ? 0 : Radius.pill,
                      borderTopRightRadius: nextVisible ? 0 : Radius.pill,
                      borderBottomRightRadius: nextVisible ? 0 : Radius.pill,
                    },
                  ]}
                />
              )}
              <View
                style={[
                  styles.circle,
                  { width: size, height: size },
                  isSelected && { backgroundColor: isToday ? theme.danger : theme.text },
                ]}>
                <AppText
                  variant="heading"
                  style={[
                    { fontSize: 17 * scale, lineHeight: 22 * scale, color: theme.text },
                    color ? { color } : null,
                    isSelected && { color: theme.background },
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
  band: { position: 'absolute', left: 0, right: 0 },
  circle: { alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
});
