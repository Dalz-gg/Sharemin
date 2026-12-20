/**
 * 年の表示：12 か月の小さなカレンダーを並べる。月を押すと、その月を開く
 */
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CalendarSettings } from '@/lib/calendar-settings';
import { monthGrid, toDateKey } from '@/lib/events';

import { useDayColor } from './shared';

export function YearView({
  year,
  today,
  settings,
  bottomInset,
  onPressMonth,
}: {
  year: number;
  today: string;
  settings: CalendarSettings;
  bottomInset: number;
  onPressMonth: (month: number) => void;
}) {
  const theme = useTheme();
  const dayColor = useDayColor(settings);
  const thisMonth = today.slice(0, 7);

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}>
      <View style={styles.grid}>
        {Array.from({ length: 12 }, (_, month) => {
          const days = monthGrid(year, month, settings.weekStart);
          const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
          const isThisMonth = `${year}-${String(month + 1).padStart(2, '0')}` === thisMonth;
          return (
            <Pressable
              key={month}
              accessibilityRole="button"
              accessibilityLabel={`${month + 1}月を開く`}
              onPress={() => onPressMonth(month)}
              style={({ pressed }) => [styles.month, pressed && { backgroundColor: theme.surfaceMuted }]}>
              <View style={[styles.monthHead, { borderBottomColor: theme.border }]}>
                <AppText variant="title" style={[styles.monthTitle, { color: isThisMonth ? theme.primary : theme.text }]}>
                  {`${month + 1}月`}
                </AppText>
                <AppText variant="meta" color="textTertiary" style={styles.monthNo}>
                  {String(month + 1).padStart(2, '0')}
                </AppText>
              </View>
              {weeks.map((week) => (
                <View key={toDateKey(week[0])} style={styles.week}>
                  {week.map((day) => {
                    const key = toDateKey(day);
                    const inMonth = day.getMonth() === month;
                    const isToday = key === today;
                    const color = dayColor(day);
                    return (
                      <View key={key} style={styles.dayCell}>
                        {inMonth && (
                          <View style={[styles.dayBox, isToday && { backgroundColor: theme.primary }]}>
                            <AppText
                              style={[
                                styles.dayText,
                                { color: color ?? theme.text },
                                isToday && { color: theme.onPrimary },
                              ]}>
                              {day.getDate()}
                            </AppText>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.two },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  month: { width: '33.33%', padding: Spacing.one + 2 },
  monthHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 3,
  },
  monthTitle: { fontSize: 17, lineHeight: 26 },
  monthNo: { fontSize: 9 },
  week: { flexDirection: 'row' },
  dayCell: { flex: 1, minWidth: 0, alignItems: 'center', height: 15 },
  dayBox: { width: 15, height: 15, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.round },
  dayText: { fontSize: 8.5, lineHeight: 11 },
});
