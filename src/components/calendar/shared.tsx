/**
 * カレンダーの部品で共通に使うもの
 * （曜日の色・予定の色・予定の札・一覧の 1 行・浮かぶボタン・開き方）
 */
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { AppText, Card, Icon, type IconName } from '@/components/ui';
import { mix, Radius, Spacing, ThemeSeeds } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CalendarEntry } from '@/lib/calendar-entries';
import type { CalendarSettings } from '@/lib/calendar-settings';
import { notify } from '@/lib/confirm';
import { formatDay, formatTimeRange, toTimeKey } from '@/lib/events';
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

/**
 * 予定の札の文字の色：予定の色を、ライトでは濃く・ダークでは明るくして読みやすくする
 * （#RRGGBB 以外の形の色は、ふつうの文字の色にする）
 */
export function useEntryInk() {
  const { scheme, palette } = useAppTheme();
  return (color: string): string => {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return palette.text;
    return scheme === 'dark' ? mix(color, palette.text, 0.3) : mix(color, palette.text, 0.35);
  };
}

export const EntryIcons: Record<CalendarEntry['kind'], IconName> = {
  event: 'calendar-clear',
  anniversary: 'heart',
  wish: 'sparkles',
  device: 'calendar-clear',
};

/** 予定を開く（スペースの予定は編集画面、やりたいことは詳細、端末の予定は内容を表示） */
export function openEntry(entry: CalendarEntry, spaceId: string) {
  if (entry.occurrence) {
    router.push({
      pathname: '/space/[spaceId]/event-form',
      params: { spaceId, eventId: entry.occurrence.event.id },
    });
  } else if (entry.kind === 'wish' && entry.itemId) {
    router.push({ pathname: '/space/[spaceId]/wish/[wishId]', params: { spaceId, wishId: entry.itemId } });
  } else if (entry.device) {
    const d = entry.device;
    const when = `${formatDay(d.start)} ${d.allDay ? '終日' : `${toTimeKey(d.start)}〜${toTimeKey(d.end)}`}`;
    notify(
      d.title,
      [when, d.location, d.calendarTitle && `カレンダー：${d.calendarTitle}`, d.notes].filter(Boolean).join('\n'),
    );
  }
}

/** うすく色を付けた背景（どんな形式の色でも使えるよう、重ねた View の透明度で作る） */
export function Tint({ color, opacity = 0.18 }: { color: string; opacity?: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]} />;
}

/** 浮かぶ丸いボタンの台（iOS 26 以降はガラスの見た目、それ以外はふつうの面） */
export function GlassPill({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const theme = useTheme();
  if (isLiquidGlassAvailable()) {
    return (
      <GlassView isInteractive style={[styles.pill, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[styles.pill, styles.pillShadow, { backgroundColor: theme.surface, borderColor: theme.border }, style]}>
      {children}
    </View>
  );
}

/** GlassPill の中に置くボタン */
export function PillButton({
  icon,
  label,
  text,
  onPress,
}: {
  icon?: IconName;
  label: string;
  text?: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      scaleTo={0.88}
      dimTo={0.6}
      style={styles.pillButton}>
      {icon && <Icon name={icon} size={22} />}
      {text && <AppText variant="heading">{text}</AppText>}
    </PressableScale>
  );
}

/**
 * 月の表示の予定の札
 * timed：時刻つきの予定は、2 行（名前と時刻）で出す
 */
export function EntryPill({
  entry,
  scale,
  height,
  showTime,
  roundLeft = true,
  roundRight = true,
}: {
  entry: CalendarEntry;
  scale: number;
  height: number;
  showTime: boolean;
  roundLeft?: boolean;
  roundRight?: boolean;
}) {
  const ink = useEntryInk();
  const theme = useTheme();
  const fontSize = Math.round(11 * scale);
  const color = ink(entry.color);
  const withIcon = entry.allDay || entry.kind === 'wish';
  return (
    <View
      style={[
        styles.entryPill,
        {
          height,
          borderTopLeftRadius: roundLeft ? 6 : 0,
          borderBottomLeftRadius: roundLeft ? 6 : 0,
          borderTopRightRadius: roundRight ? 6 : 0,
          borderBottomRightRadius: roundRight ? 6 : 0,
          backgroundColor: theme.background,
        },
      ]}>
      <Tint color={entry.color} opacity={0.3} />
      <View style={styles.entryPillRow}>
        {withIcon && (
          <View style={[styles.entryIcon, { width: fontSize + 3, height: fontSize + 3, backgroundColor: entry.color }]}>
            <Icon name={EntryIcons[entry.kind]} size={fontSize - 3} color="onPrimary" />
          </View>
        )}
        <AppText
          variant="label"
          numberOfLines={1}
          ellipsizeMode="clip"
          style={[
            styles.flex,
            {
              fontSize,
              lineHeight: Math.round(fontSize * 1.35),
              color,
              textDecorationLine: entry.done ? 'line-through' : 'none',
            },
          ]}>
          {entry.title}
        </AppText>
      </View>
      {showTime && (
        <AppText
          variant="small"
          numberOfLines={1}
          style={{ fontSize: fontSize - 1, lineHeight: Math.round(fontSize * 1.3), color, opacity: 0.8 }}>
          {toTimeKey(entry.start)}
        </AppText>
      )}
    </View>
  );
}

/** 予定の一覧の 1 行（月の表示の下の一覧・これからの予定で使う） */
export function EntryRow({
  entry,
  spaceId,
  scale = 1,
  showDate = false,
}: {
  entry: CalendarEntry;
  spaceId: string;
  scale?: number;
  showDate?: boolean;
}) {
  const event = entry.occurrence?.event;
  const time = entry.allDay
    ? '終日'
    : formatTimeRange({ start: entry.start, end: entry.end, event: { all_day: false } as never });
  const detail = [showDate ? formatDay(entry.start) : null, entry.kind === 'device' ? time : null, entry.detail]
    .filter(Boolean)
    .join('・');
  return (
    <Card onPress={() => openEntry(entry, spaceId)} style={styles.rowCard}>
      <View style={styles.row}>
        <View style={[styles.rowBar, { backgroundColor: entry.color }]} />
        <View style={styles.rowBody}>
          <View style={styles.rowTitle}>
            <AppText
              variant="heading"
              numberOfLines={1}
              style={[styles.shrink, { fontSize: 16 * scale, lineHeight: 24 * scale }, entry.done && styles.done]}>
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
            {detail}
          </AppText>
        </View>
        <Icon name="chevron-forward" size={16} color="textTertiary" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    minHeight: 48,
    overflow: 'hidden',
  },
  pillShadow: {
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  pillButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
  },
  entryPill: { overflow: 'hidden', paddingHorizontal: 3, justifyContent: 'center' },
  entryPillRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  entryIcon: { borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  rowCard: { paddingVertical: Spacing.two + 2, paddingLeft: Spacing.two + 2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  rowBar: { width: 4, alignSelf: 'stretch', borderRadius: Radius.pill },
  rowBody: { flex: 1, gap: 1 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  shrink: { flexShrink: 1 },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
});
