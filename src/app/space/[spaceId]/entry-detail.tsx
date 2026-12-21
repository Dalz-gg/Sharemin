import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Icon,
  IconButton,
  Loading,
  Screen,
  type IconName,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { resolveCalendarColor, useCalendarSettings } from '@/lib/calendar-settings';
import { confirm } from '@/lib/confirm';
import { getExternalEvent } from '@/lib/entry-detail';
import { toMessage } from '@/lib/errors';
import { deleteEvent, EventKinds, fetchEvent, reminderLabel, toTimeKey, Weekdays, type SpaceEvent } from '@/lib/events';
import { syncReminders } from '@/lib/reminders';
import { useSpace } from '@/lib/space-context';
import { mapOpenUrl } from '@/lib/wishes';

/** 詳細に出す形（スペースの予定と、自分のカレンダーの予定をそろえたもの） */
type Detail = {
  title: string;
  start: Date;
  end: Date | null;
  allDay: boolean;
  location: string;
  notes: string;
  calendar: string;
  rows: { icon: IconName; label: string; value: string }[];
  /** スペースの予定のときだけ */
  event?: SpaceEvent;
};

const HOUR = 44;

/** 予定の詳細（スペースの予定・照会カレンダー・端末のカレンダー） */
export default function EntryDetailScreen() {
  const params = useLocalSearchParams<{
    eventId?: string;
    start?: string;
    externalId?: string;
    color?: string;
  }>();
  const theme = useTheme();
  const userId = useUserId();
  const settings = useCalendarSettings();
  const { spaceId, space, members, memberName } = useSpace();
  const [event, setEvent] = useState<SpaceEvent | null>(null);
  const [loading, setLoading] = useState(Boolean(params.eventId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.eventId) return;
    let active = true;
    fetchEvent(params.eventId)
      .then((loaded) => active && setEvent(loaded))
      .catch((e) => active && setError(toMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [params.eventId]);

  if (loading) return <Loading />;

  const external = params.externalId ? getExternalEvent(params.externalId) : undefined;
  let detail: Detail | null = null;
  if (event) {
    const base = new Date(event.starts_at);
    // くり返す記念日は、開いた年の日付で見せる
    const start = params.start ? new Date(params.start) : base;
    const end = event.ends_at ? new Date(start.getTime() + (new Date(event.ends_at).getTime() - base.getTime())) : null;
    const years = event.repeat === 'yearly' ? start.getFullYear() - base.getFullYear() : 0;
    const rows: Detail['rows'] = [
      {
        icon: EventKinds[event.kind].icon,
        label: '種類',
        value: EventKinds[event.kind].label,
      },
    ];
    if (event.repeat === 'yearly')
      rows.push({
        icon: 'repeat-outline',
        label: 'くり返し',
        value: `毎年${years > 0 ? `・${years}周年` : ''}`,
      });
    rows.push({
      icon: 'notifications-outline',
      label: '通知',
      value: reminderLabel(event),
    });
    rows.push({
      icon: event.visibility === 'private' ? 'lock-closed-outline' : 'people-outline',
      label: '公開範囲',
      value: event.visibility === 'private' ? '自分だけ' : 'メンバー全員',
    });
    rows.push({
      icon: 'person-outline',
      label: '追加した人',
      value: memberName(event.created_by),
    });
    detail = {
      title: event.title,
      start,
      end,
      allDay: event.all_day,
      location: event.location,
      notes: event.note,
      calendar: space?.name ?? 'スペース',
      rows,
      event,
    };
  } else if (external) {
    detail = {
      title: external.title,
      start: external.start,
      end: external.end,
      allDay: external.allDay,
      location: external.location,
      notes: external.notes,
      calendar: external.calendarTitle || 'カレンダー',
      rows: [],
    };
  }

  if (!detail) {
    return (
      <Screen>
        <ErrorText message={error} />
        <EmptyState
          icon="search-outline"
          title="予定が見つかりません"
          message="削除されたか、もう一度カレンダーから開く必要があります。"
        />
      </Screen>
    );
  }

  const color =
    params.color ||
    (event
      ? resolveCalendarColor(
          event.kind === 'anniversary' ? settings.anniversaryColor : settings.eventColor,
          theme.primary,
        )
      : theme.primary);
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canEdit = Boolean(event && (event.created_by === userId || isOwner));

  async function remove() {
    if (!event) return;
    const ok = await confirm(`${EventKinds[event.kind].label}を削除`, `「${event.title}」を削除しますか？`, '削除する');
    if (!ok) return;
    setBusy(true);
    try {
      await deleteEvent(event.id);
      syncReminders();
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(false);
    }
  }

  const { dateLine, timeLine } = describeWhen(detail.start, detail.end, detail.allDay);

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: '',
          headerRight: canEdit
            ? () => (
                <IconButton
                  name="create-outline"
                  label="編集"
                  onPress={() =>
                    router.replace({
                      pathname: '/space/[spaceId]/event-form',
                      params: { spaceId, eventId: event!.id },
                    })
                  }
                />
              )
            : undefined,
        }}
      />

      {/* タイトルと日時（左にカレンダーの色の線） */}
      <View style={styles.head}>
        <View style={[styles.bar, { backgroundColor: color }]} />
        <View style={styles.flex}>
          <AppText variant="display" selectable>
            {detail.title}
          </AppText>
          <AppText variant="heading">{dateLine}</AppText>
          <AppText variant="heading" color="textSecondary">
            {timeLine}
          </AppText>
        </View>
      </View>

      {/* 時刻つきの予定は、その前後の時間の流れの中に置いて見せる */}
      {!detail.allDay && <MiniTimeline title={detail.title} start={detail.start} end={detail.end} color={color} />}

      <Card style={styles.rows}>
        <Row icon="calendar-outline" label="カレンダー">
          <View style={styles.valueRow}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <AppText color="textSecondary" numberOfLines={1} style={styles.shrink}>
              {detail.calendar}
            </AppText>
          </View>
        </Row>
        {detail.location !== '' && (
          <Row icon="location-outline" label="場所" onPress={() => Linking.openURL(mapOpenUrl(detail.location))}>
            <AppText color="primary" numberOfLines={2} style={[styles.shrink, styles.right]}>
              {detail.location}
            </AppText>
          </Row>
        )}
        {detail.rows.map((row) => (
          <Row key={row.label} icon={row.icon} label={row.label}>
            <AppText color="textSecondary" numberOfLines={1} style={[styles.shrink, styles.right]}>
              {row.value}
            </AppText>
          </Row>
        ))}
      </Card>

      {detail.notes.trim() !== '' && (
        <Card style={styles.notes}>
          <AppText variant="label" color="textSecondary">
            メモ
          </AppText>
          <AppText selectable>{detail.notes.trim()}</AppText>
        </Card>
      )}

      <ErrorText message={error} />
      {canEdit && <Button title="予定を削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy} />}
      {event && !canEdit && (
        <AppText variant="small" color="textTertiary" style={styles.center}>
          変更や削除ができるのは、作った人とスペースのオーナーだけです。
        </AppText>
      )}
      {!event && (
        <AppText variant="small" color="textTertiary" style={styles.center}>
          {params.externalId?.startsWith('feed:')
            ? '照会カレンダーの予定です。変更は元のカレンダー（iCloud など）で行ってください。'
            : '自分のカレンダーの予定です。ほかのメンバーには見えません。'}
        </AppText>
      )}
    </Screen>
  );
}

/** 「2026年12月21日 月曜日」と「15:00 – 16:30」（何日かにまたがるときは期間） */
function describeWhen(start: Date, end: Date | null, allDay: boolean) {
  const long = (d: Date) => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${Weekdays[d.getDay()]}曜日`;
  const short = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}（${Weekdays[d.getDay()]}）`;
  // 終日の終わりは「次の日の 0:00」で入っていることが多いので、1 ミリ秒戻して最後の日を出す
  const last = end ? new Date(end.getTime() - (allDay ? 1 : 0)) : start;
  const sameDay = last.toDateString() === start.toDateString() || last < start;
  if (allDay)
    return {
      dateLine: sameDay ? long(start) : `${short(start)} 〜 ${short(last)}`,
      timeLine: '終日',
    };
  if (sameDay)
    return {
      dateLine: long(start),
      timeLine: end && end > start ? `${toTimeKey(start)} – ${toTimeKey(end)}` : toTimeKey(start),
    };
  return {
    dateLine: `${short(start)} ${toTimeKey(start)} から`,
    timeLine: `${short(last)} ${toTimeKey(last)} まで`,
  };
}

/** 予定の前後 1 時間ずつを入れた、小さな時間割 */
function MiniTimeline({ title, start, end, color }: { title: string; start: Date; end: Date | null; color: string }) {
  const theme = useTheme();
  const startH = start.getHours() + start.getMinutes() / 60;
  const sameDay = end && end.toDateString() === start.toDateString();
  const endH = end && end > start ? (sameDay ? end.getHours() + end.getMinutes() / 60 : 24) : startH + 0.5;
  const from = Math.max(0, Math.floor(startH) - 1);
  const to = Math.min(24, Math.ceil(endH) + 1);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const top = (startH - from) * HOUR;
  const height = Math.max(22, (endH - startH) * HOUR);
  return (
    <Card style={[styles.timeline, { height: (to - from) * HOUR + Spacing.three * 2 + 4 }]}>
      {hours.map((h) => (
        <View key={h} style={[styles.hourLine, { top: Spacing.three + (h - from) * HOUR - 8 }]}>
          <AppText variant="meta" color="textTertiary" style={styles.hourLabel}>
            {`${String(h).padStart(2, '0')}:00`}
          </AppText>
          <View style={[styles.rule, { backgroundColor: theme.border }]} />
        </View>
      ))}
      <View
        style={[
          styles.block,
          { top: Spacing.three + top, height, borderColor: color, backgroundColor: theme.surface },
        ]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: 0.18 }]} />
        <View style={[styles.blockEdge, { backgroundColor: color }]} />
        <AppText variant="label" numberOfLines={1}>
          {title}
        </AppText>
        {height >= 40 && (
          <AppText variant="small" color="textSecondary" numberOfLines={1}>
            {end && end > start ? `${toTimeKey(start)} – ${toTimeKey(end)}` : toTimeKey(start)}
          </AppText>
        )}
      </View>
    </Card>
  );
}

function Row({
  icon,
  label,
  onPress,
  children,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'link' : undefined}
      style={({ pressed }) => [styles.row, { borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={18} color="textTertiary" />
      <AppText variant="label" style={styles.rowLabel}>
        {label}
      </AppText>
      <View style={styles.rowValue}>{children}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  right: { textAlign: 'right' },
  center: { textAlign: 'center' },
  head: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  bar: { width: 4, borderRadius: 2 },
  timeline: { padding: 0, overflow: 'hidden' },
  hourLine: {
    height: 16,
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  hourLabel: { width: 40 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  block: {
    position: 'absolute',
    zIndex: 1,
    left: Spacing.three + 40 + Spacing.two,
    right: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingLeft: Spacing.two + 4,
    paddingRight: Spacing.two,
    paddingVertical: 3,
    overflow: 'hidden',
    justifyContent: 'flex-start',
  },
  blockEdge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  rows: { paddingVertical: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingVertical: Spacing.two + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: -StyleSheet.hairlineWidth,
  },
  rowLabel: { width: 80 },
  rowValue: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    flexShrink: 1,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  notes: { gap: Spacing.one + 2 },
});
