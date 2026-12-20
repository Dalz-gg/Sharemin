/**
 * カレンダーの部品で共通に使うもの（デザインは「紙と墨」）
 * 曜日の色・予定の色・予定の札・日付の列・一覧の 1 行・浮かぶボタン・開き方
 */
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';
import { AppText, Icon, Stamp, type IconName } from '@/components/ui';
import { mix, softShadow, Spacing, Radius } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import type { CalendarEntry } from '@/lib/calendar-entries';
import type { CalendarSettings } from '@/lib/calendar-settings';
import { notify } from '@/lib/confirm';
import { daysUntil, formatDay, formatDaysUntil, formatTimeRange, toTimeKey } from '@/lib/events';
import { holidayName } from '@/lib/holidays';
import { useAppTheme } from '@/lib/theme-context';

/** 曜日の英語の略（日付の下に小さく添える。Weekdays と同じ並び） */
export const WeekdaysEn = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

/** 土曜（青）・日曜と祝日（赤）の色 */
export function useWeekendColors() {
  const { palette } = useAppTheme();
  return { saturday: palette.info, sunday: palette.danger };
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
 * 予定の札の文字の色：予定の色を墨に寄せて、紙の上でも読みやすくする
 * （#RRGGBB 以外の形の色は、ふつうの文字の色にする）
 */
export function useEntryInk() {
  const { scheme, palette } = useAppTheme();
  return (color: string): string => {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return palette.text;
    return mix(color, palette.text, scheme === 'dark' ? 0.35 : 0.55);
  };
}

export const EntryIcons: Record<CalendarEntry['kind'], IconName> = {
  event: 'calendar-clear-outline',
  anniversary: 'heart-outline',
  wish: 'sparkles-outline',
  device: 'phone-portrait-outline',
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

/** 浮かぶボタンの台：丸みのあるバー（細い枠とやわらかい影） */
export function InkBox({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: theme.surface, borderColor: theme.border },
        softShadow(theme.shadow),
        style,
      ]}>
      {children}
    </View>
  );
}

/** InkBox の中に置くボタン */
export function BoxButton({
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
      scaleTo={0.9}
      dimTo={0.6}
      style={styles.boxButton}>
      {icon && <Icon name={icon} size={21} />}
      {text && <AppText variant="heading">{text}</AppText>}
    </PressableScale>
  );
}

/** 予定を足す、丸いボタン（アクセントの色） */
export function AddSquare({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      scaleTo={0.9}
      style={[styles.add, { backgroundColor: theme.primary, borderColor: theme.primary }, softShadow(theme.shadow, 2)]}>
      <Icon name="add" size={28} color="onPrimary" />
    </PressableScale>
  );
}

/** 月の表示・終日の欄の予定の札（角のない、うすく色を付けた札） */
export function EntryPill({
  entry,
  scale,
  height,
  showTime,
}: {
  entry: CalendarEntry;
  scale: number;
  height: number;
  showTime: boolean;
}) {
  const ink = useEntryInk();
  const theme = useTheme();
  const fonts = useFontNames();
  const fontSize = Math.round(11 * scale);
  const color = ink(entry.color);
  const strong = entry.allDay && entry.kind !== 'wish';
  return (
    <View style={[styles.entryPill, { height, backgroundColor: theme.surface, borderColor: entry.color }]}>
      <Tint color={entry.color} opacity={strong ? 0.32 : 0.14} />
      <AppText
        numberOfLines={1}
        ellipsizeMode="clip"
        style={{
          fontFamily: fonts.bold,
          fontSize,
          lineHeight: Math.round(fontSize * 1.35),
          color,
          textDecorationLine: entry.done ? 'line-through' : 'none',
        }}>
        {entry.title}
      </AppText>
      {showTime && (
        <AppText
          numberOfLines={1}
          style={{ fontFamily: fonts.mono, fontSize: fontSize - 1.5, lineHeight: Math.round(fontSize * 1.3), color }}>
          {toTimeKey(entry.start)}
        </AppText>
      )}
    </View>
  );
}

/**
 * 日付の列：大きな日付の数字（見出しの書体）と、その下に曜日の略（THU）
 * 今日は朱色の数字
 */
export function DateColumn({ date, isToday = false, scale = 1 }: { date: Date; isToday?: boolean; scale?: number }) {
  const theme = useTheme();
  const fonts = useFontNames();
  return (
    <View style={styles.dateColumn}>
      <AppText
        style={{
          fontFamily: fonts.display,
          fontSize: 26 * scale,
          lineHeight: 30 * scale,
          color: isToday ? theme.primary : theme.text,
        }}>
        {date.getDate()}
      </AppText>
      <AppText variant="meta" color="textSecondary" style={{ fontSize: 10 * scale }}>
        {WeekdaysEn[date.getDay()]}
      </AppText>
    </View>
  );
}

/**
 * 予定の一覧の 1 行：日付の列・名前と時刻・右に「今日」のハンコか「3日後」
 * 行の下に細い線を引いて並べる（カードにはしない）
 */
export function EntryLine({
  title,
  detail,
  date,
  color,
  done = false,
  icons,
  showDays = true,
  scale = 1,
  onPress,
}: {
  title: string;
  detail: string;
  date: Date;
  color: string;
  done?: boolean;
  /** 名前の横に出す小さなアイコン（鍵・通知など） */
  icons?: IconName[];
  /** 右に「今日」「3日後」を出す */
  showDays?: boolean;
  scale?: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const days = daysUntil(date);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${formatDay(date)} ${title}`}
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.line, { borderBottomColor: theme.border }]}>
      <DateColumn date={date} isToday={days === 0} scale={scale} />
      <View style={styles.lineBody}>
        <View style={styles.lineTitle}>
          <View style={[styles.mark, { backgroundColor: color }]} />
          <AppText
            variant="heading"
            numberOfLines={1}
            style={[styles.shrink, { fontSize: 15 * scale, lineHeight: 22 * scale }, done && styles.done]}>
            {title}
          </AppText>
          {icons?.map((name) => <Icon key={name} name={name} size={13} color="textTertiary" />)}
        </View>
        <AppText
          variant="small"
          color="textSecondary"
          numberOfLines={1}
          style={{ fontSize: 12 * scale, lineHeight: 18 * scale }}>
          {detail}
        </AppText>
      </View>
      {showDays &&
        (days === 0 ? (
          <Stamp label="今日" size={40} />
        ) : (
          <AppText variant="meta" color={days < 0 ? 'textTertiary' : 'text'} style={styles.daysText}>
            {formatDaysUntil(days).replace('あと', '')}
            {days > 1 ? '後' : ''}
          </AppText>
        ))}
    </PressableScale>
  );
}

/** カレンダーの予定を EntryLine で出す */
export function EntryRow({
  entry,
  spaceId,
  scale = 1,
  showDays = false,
}: {
  entry: CalendarEntry;
  spaceId: string;
  scale?: number;
  showDays?: boolean;
}) {
  const event = entry.occurrence?.event;
  const time = entry.allDay
    ? '終日'
    : formatTimeRange({ start: entry.start, end: entry.end, event: { all_day: false } as never });
  const icons: IconName[] = [];
  if (event?.visibility === 'private') icons.push('lock-closed-outline');
  if (event && event.remind_before !== null) icons.push('notifications-outline');
  return (
    <EntryLine
      title={entry.title}
      detail={[entry.kind === 'device' ? time : null, entry.detail].filter(Boolean).join('・')}
      date={entry.start}
      color={entry.color}
      done={entry.done}
      icons={icons}
      showDays={showDays}
      scale={scale}
      onPress={() => openEntry(entry, spaceId)}
    />
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  box: {
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: Spacing.one,
    minHeight: 46,
  },
  boxButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
  },
  add: { borderRadius: Radius.round, width: 52, height: 52, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  entryPill: { borderRadius: Radius.small, overflow: 'hidden', paddingHorizontal: 3, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  dateColumn: { width: 48, alignItems: 'center' },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lineBody: { flex: 1, gap: 1 },
  lineTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  mark: { width: 8, height: 8 },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
  daysText: { minWidth: 44, textAlign: 'right', fontSize: 12 },
});
