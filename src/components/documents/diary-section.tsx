import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { MoodBadge, MoodPlaceholder } from '@/components/mood-mark';
import { AppText, Button, Card, EmptyState, Icon, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import {
  DocumentKinds,
  firstLine,
  formatDiaryDate,
  Moods,
  thisWeekKeys,
  todayKey,
  type Document,
} from '@/lib/documents';
import { useSpace } from '@/lib/space-context';

const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'];

/** 日記：今週の気分と、日付ごとのタイムライン */
export function DiarySection({ docs }: { docs: Document[] }) {
  const userId = useUserId();
  const { spaceId } = useSpace();
  const today = todayKey();

  const mine = new Map(docs.filter((d) => d.created_by === userId).map((d) => [d.diary_date ?? '', d]));

  /** その日の自分の日記を開く（なければ新しく書く） */
  function openDay(date: string) {
    const existing = mine.get(date);
    router.push({
      pathname: '/space/[spaceId]/doc/[docId]',
      params: existing ? { spaceId, docId: existing.id } : { spaceId, docId: 'new', kind: 'diary', date },
    });
  }

  // 日付ごとにまとめる（一覧はすでに新しい日付順）
  const groups: { date: string; entries: Document[] }[] = [];
  for (const doc of docs) {
    const date = doc.diary_date ?? '';
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.entries.push(doc);
    else groups.push({ date, entries: [doc] });
  }

  return (
    <>
      <WeekStrip mine={mine} today={today} onPressDay={openDay} />
      <Button
        title={mine.has(today) ? '今日の日記を開く' : '今日の日記を書く'}
        icon="create-outline"
        variant={mine.has(today) ? 'secondary' : 'primary'}
        onPress={() => openDay(today)}
      />

      {docs.length === 0 ? (
        <EmptyState icon={DocumentKinds.diary.icon} title="日記はまだありません" message={DocumentKinds.diary.empty} />
      ) : (
        groups.map((group) => (
          <View key={group.date} style={styles.group}>
            <View style={styles.dateRow}>
              <Icon name="calendar-clear-outline" size={14} color="textSecondary" />
              <AppText variant="label" color="textSecondary">
                {formatDiaryDate(group.date, today)}
              </AppText>
            </View>
            {group.entries.map((entry) => (
              <DiaryCard key={entry.id} entry={entry} />
            ))}
          </View>
        ))
      )}
    </>
  );
}

/** 今週の気分（自分の日記の気分を、月曜から日曜まで並べる） */
function WeekStrip({
  mine,
  today,
  onPressDay,
}: {
  mine: Map<string, Document>;
  today: string;
  onPressDay: (date: string) => void;
}) {
  const theme = useTheme();
  const days = thisWeekKeys();
  return (
    <Card style={styles.week}>
      <SectionTitle icon="happy-outline" title="今週の気分" />
      <View style={styles.weekRow}>
        {days.map((date, i) => {
          const entry = mine.get(date);
          const isToday = date === today;
          const future = date > today;
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityLabel={`${WEEKDAYS[i]}曜日${entry?.mood ? `・${Moods[entry.mood].label}` : ''}`}
              disabled={future}
              onPress={() => onPressDay(date)}
              style={({ pressed }) => [
                styles.day,
                isToday && { backgroundColor: theme.primarySoft },
                { opacity: future ? 0.4 : pressed ? 0.6 : 1 },
              ]}>
              <AppText variant="small" color={isToday ? 'primary' : 'textSecondary'}>
                {WEEKDAYS[i]}
              </AppText>
              {entry?.mood ? <MoodBadge mood={entry.mood} size={34} /> : <MoodPlaceholder size={34} highlight={isToday} />}
              <AppText variant="small" color={isToday ? 'primary' : 'textTertiary'}>
                {Number(date.slice(8))}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

function DiaryCard({ entry }: { entry: Document }) {
  const userId = useUserId();
  const { spaceId, memberName } = useSpace();
  const mine = entry.created_by === userId;
  const headline = entry.title.trim() || firstLine(entry.body);
  const rest = entry.title.trim() ? entry.body.trim() : entry.body.trim().split('\n').slice(1).join('\n').trim();

  return (
    <Card
      onPress={() => router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: entry.id } })}>
      <View style={styles.entry}>
        {entry.mood ? <MoodBadge mood={entry.mood} size={40} /> : <MoodPlaceholder size={40} />}
        <View style={styles.entryBody}>
          <View style={styles.metaRow}>
            {!mine && <Icon name="person-circle-outline" size={14} color="primary" />}
            <AppText variant="label" color={mine ? 'textSecondary' : 'primary'} numberOfLines={1}>
              {mine ? '自分' : memberName(entry.created_by)}
            </AppText>
            {entry.mood && (
              <AppText variant="small" color="textTertiary">
                {Moods[entry.mood].label}
              </AppText>
            )}
            {entry.visibility === 'private' && <Icon name="lock-closed-outline" size={12} color="textTertiary" />}
          </View>
          <AppText variant="heading" numberOfLines={1}>
            {headline || '（本文なし）'}
          </AppText>
          {rest !== '' && (
            <AppText color="textSecondary" numberOfLines={2}>
              {rest}
            </AppText>
          )}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  week: { gap: Spacing.two + 2 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 2 },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one + 2,
    borderRadius: Radius.medium,
  },
  group: { gap: Spacing.two },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2, marginTop: Spacing.one },
  entry: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  entryBody: { flex: 1, gap: Spacing.half },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
});
