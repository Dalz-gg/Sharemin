import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  daysUntil,
  EventKinds,
  formatDay,
  formatDaysUntil,
  formatTimeRange,
  formatYears,
  type Occurrence,
} from '@/lib/events';

import { AppText, Card, Icon, IconBadge } from './ui';

/**
 * 予定・記念日の 1 行。押すと詳細（編集）を開く
 * showDate：日付と「あと◯日」も出す（これからの予定・ホーム用）
 */
export function EventRow({ occurrence, showDate = false }: { occurrence: Occurrence; showDate?: boolean }) {
  const theme = useTheme();
  const { event } = occurrence;
  const days = daysUntil(occurrence.start);
  const details = [
    showDate ? formatDay(occurrence.start) : null,
    formatTimeRange(occurrence),
    formatYears(occurrence),
    event.location,
  ].filter(Boolean);

  return (
    <Card
      onPress={() =>
        router.push({
          pathname: '/space/[spaceId]/event-form',
          params: { spaceId: event.space_id, eventId: event.id },
        })
      }>
      <View style={styles.row}>
        <IconBadge name={EventKinds[event.kind].icon} size={40} />
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <AppText variant="heading" numberOfLines={1} style={styles.flexShrink}>
              {event.title}
            </AppText>
            {event.visibility === 'private' && <Icon name="lock-closed-outline" size={14} color="textTertiary" />}
            {event.remind_before !== null && <Icon name="notifications-outline" size={14} color="textTertiary" />}
          </View>
          <AppText variant="small" color="textSecondary" numberOfLines={1}>
            {details.join('・')}
          </AppText>
        </View>
        {showDate ? (
          <View style={[styles.days, { backgroundColor: days <= 7 ? theme.primarySoft : theme.surfaceMuted }]}>
            <AppText variant="label" color={days <= 7 ? 'primary' : 'textSecondary'}>
              {formatDaysUntil(days)}
            </AppText>
          </View>
        ) : (
          <Icon name="chevron-forward" size={18} color="textTertiary" />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1, gap: Spacing.half },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  flexShrink: { flexShrink: 1 },
  days: { paddingHorizontal: Spacing.two + 2, paddingVertical: Spacing.one, borderRadius: Radius.pill },
});
