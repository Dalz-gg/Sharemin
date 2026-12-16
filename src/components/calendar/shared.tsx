/**
 * カレンダーの部品で共通に使うもの（曜日の色・予定の小さな札・一覧の 1 行・開き方）
 */
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, Icon, type IconName } from '@/components/ui';
import { Radius, Spacing, ThemeSeeds } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CalendarEntry } from '@/lib/calendar-entries';
import type { CalendarSettings } from '@/lib/calendar-settings';
import { notify } from '@/lib/confirm';
import { formatDay, formatTimeRange } from '@/lib/events';
import { holidayName } from '@/lib/holidays';
import { useAppTheme } from '@/lib/theme-context';

/** 土曜（青）・日曜と祝日（赤）の色 */
export function useWeekendColors() {
  const { scheme, palette } = useAppTheme();
  return { saturday: ThemeSeeds.blue[scheme], sunday: palette.danger };
}

/**
 * 日付の数字の色（土曜は青、日曜・祝日は赤。設定でオフにできる）
 * 色を変えないときは null
 */
export function useDayColor(settings: CalendarSettings) {
  const colors = useWeekendColors();
  return (date: Date): string | null => {
    if (settings.showHolidays && holidayName(date)) return colors.sunday;
    if (!settings.colorWeekends) return null;
    if (date.getDay() === 0) return colors.sunday;
    if (date.getDay() === 6) return colors.saturday;
    return null;
  };
}

/** 曜日の見出しの色 */
export function useWeekdayColor(settings: CalendarSettings) {
  const colors = useWeekendColors();
  return (weekday: number): string | null => {
    if (!settings.colorWeekends) return null;
    if (weekday === 0) return colors.sunday;
    if (weekday === 6) return colors.saturday;
    return null;
  };
}

export const EntryIcons: Record<CalendarEntry['kind'], IconName> = {
  event: 'calendar-outline',
  anniversary: 'heart-outline',
  todo: 'checkbox-outline',
  wish: 'sparkles-outline',
  device: 'phone-portrait-outline',
};

/** 予定を開く（スペースの予定は編集画面、TODO は項目の詳細、端末の予定は内容を表示） */
export function openEntry(entry: CalendarEntry, spaceId: string) {
  if (entry.occurrence) {
    router.push({
      pathname: '/space/[spaceId]/event-form',
      params: { spaceId, eventId: entry.occurrence.event.id },
    });
  } else if (entry.kind === 'todo' && entry.itemId) {
    router.push({ pathname: '/space/[spaceId]/todo/[todoId]', params: { spaceId, todoId: entry.itemId } });
  } else if (entry.kind === 'wish' && entry.itemId) {
    router.push({ pathname: '/space/[spaceId]/wish/[wishId]', params: { spaceId, wishId: entry.itemId } });
  } else if (entry.device) {
    const d = entry.device;
    const when = `${formatDay(d.start)} ${d.allDay ? '終日' : formatTimeRange({ start: d.start, end: d.end, event: { all_day: false } as never })}`;
    notify(d.title, [when, d.location, d.calendarTitle && `カレンダー：${d.calendarTitle}`, d.notes].filter(Boolean).join('\n'));
  }
}

/** うすく色を付けた背景（どんな形式の色でも使えるよう、重ねた View の透明度で作る） */
export function Tint({ color, opacity = 0.18 }: { color: string; opacity?: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]} />;
}

/** 月の表のマスに入れる、予定の小さな札 */
export function EntryChip({ entry, scale }: { entry: CalendarEntry; scale: number }) {
  const theme = useTheme();
  const solid = entry.allDay && entry.kind !== 'todo' && entry.kind !== 'wish';
  const fontSize = Math.round(10 * scale);
  return (
    <View style={[styles.chip, { height: Math.round(fontSize * 1.5) }]}>
      <Tint color={entry.color} opacity={solid ? 0.32 : 0.14} />
      <View style={[styles.chipBar, { backgroundColor: entry.color }]} />
      <AppText
        variant="small"
        numberOfLines={1}
        ellipsizeMode="clip"
        style={[
          styles.chipText,
          {
            fontSize,
            lineHeight: Math.round(fontSize * 1.4),
            color: theme.text,
            textDecorationLine: entry.done ? 'line-through' : 'none',
            opacity: entry.done ? 0.6 : 1,
          },
        ]}>
        {entry.title}
      </AppText>
    </View>
  );
}

/** 予定の一覧の 1 行（日の表示・選んだ日の一覧で使う） */
export function EntryRow({ entry, spaceId, scale = 1 }: { entry: CalendarEntry; spaceId: string; scale?: number }) {
  const event = entry.occurrence?.event;
  return (
    <Card onPress={() => openEntry(entry, spaceId)} style={styles.rowCard}>
      <View style={styles.row}>
        <View style={[styles.rowBar, { backgroundColor: entry.color }]} />
        <Icon name={entry.done ? 'checkbox' : EntryIcons[entry.kind]} size={18} color="textSecondary" />
        <View style={styles.rowBody}>
          <View style={styles.rowTitle}>
            <AppText
              variant="heading"
              numberOfLines={1}
              style={[
                styles.shrink,
                { fontSize: 16 * scale, lineHeight: 24 * scale },
                entry.done && styles.done,
              ]}>
              {entry.title}
            </AppText>
            {event?.visibility === 'private' && <Icon name="lock-closed-outline" size={14} color="textTertiary" />}
            {event && event.remind_before !== null && (
              <Icon name="notifications-outline" size={14} color="textTertiary" />
            )}
          </View>
          <AppText
            variant="small"
            color="textSecondary"
            numberOfLines={1}
            style={{ fontSize: 12 * scale, lineHeight: 18 * scale }}>
            {entry.kind === 'device' ? `${entry.allDay ? '終日' : timeText(entry)}・${entry.detail}` : entry.detail}
          </AppText>
        </View>
        <Icon name="chevron-forward" size={16} color="textTertiary" />
      </View>
    </Card>
  );
}

function timeText(entry: CalendarEntry) {
  return formatTimeRange({ start: entry.start, end: entry.end, event: { all_day: entry.allDay } as never });
}

/** 右下に浮かぶ「＋」ボタン */
export function AddButton({ onPress, label }: { onPress: () => void; label: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.fab, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name="add" size={28} color="onPrimary" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: 4,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 1,
  },
  chipBar: { width: 2.5, alignSelf: 'stretch' },
  chipText: { flex: 1, paddingHorizontal: 3 },
  rowCard: { paddingVertical: Spacing.two + 2, paddingLeft: Spacing.two + 2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  rowBar: { width: 4, alignSelf: 'stretch', borderRadius: Radius.pill },
  rowBody: { flex: 1, gap: 1 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  shrink: { flexShrink: 1 },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
  fab: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.three,
    width: 56,
    height: 56,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
});
