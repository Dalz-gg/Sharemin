import { router } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';
import { formatDay, formatTimeRange, formatYears, type Occurrence } from '@/lib/events';

import { EntryLine } from './calendar/shared';
import type { IconName } from './ui';

/**
 * 予定・記念日の 1 行（大きな日付・名前と時刻・「今日」のハンコか「3日後」）。押すと詳細（編集）を開く
 * showDate：時刻の前に「12/24（木）」も出す（これからの予定・検索の結果用）
 */
export function EventRow({ occurrence, showDate = false }: { occurrence: Occurrence; showDate?: boolean }) {
  const theme = useTheme();
  const { event } = occurrence;
  const icons: IconName[] = [];
  if (event.visibility === 'private') icons.push('lock-closed-outline');
  if (event.remind_before !== null) icons.push('notifications-outline');
  const detail = [
    showDate && occurrence.start.getFullYear() !== new Date().getFullYear() ? `${occurrence.start.getFullYear()}年` : null,
    showDate ? formatDay(occurrence.start) : null,
    event.kind === 'anniversary' ? '記念日' : null,
    formatTimeRange(occurrence),
    formatYears(occurrence),
    event.location,
  ].filter(Boolean);

  return (
    <EntryLine
      title={event.title}
      detail={detail.join('・')}
      date={occurrence.start}
      color={event.kind === 'anniversary' ? theme.accent : theme.primary}
      icons={icons}
      onPress={() =>
        router.push({
          pathname: '/space/[spaceId]/event-form',
          params: { spaceId: event.space_id, eventId: event.id },
        })
      }
    />
  );
}
