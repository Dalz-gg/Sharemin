import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EventRow } from '@/components/event-row';
import { FadeInView } from '@/components/motion';
import { AppText, EmptyState, ErrorText, Rule, Screen, TextField } from '@/components/ui';
import { toMessage } from '@/lib/errors';
import { fetchUpcoming, searchEvents, type Occurrence } from '@/lib/events';
import { useSpace } from '@/lib/space-context';

/**
 * 予定の検索（mode=upcoming のときは「これからの予定」の一覧）
 */
export default function CalendarSearchScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const { spaceId } = useSpace();
  const upcomingMode = mode === 'upcoming';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Occurrence[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // これからの予定
  useEffect(() => {
    if (!upcomingMode) return;
    fetchUpcoming(spaceId, 50)
      .then(setResults)
      .catch((e) => setError(toMessage(e)));
  }, [upcomingMode, spaceId]);

  // 検索（打ち終わって少し待ってからさがす）
  useEffect(() => {
    if (upcomingMode) return;
    const text = query.trim();
    const timer = setTimeout(() => {
      if (!text) {
        setResults(null);
        return;
      }
      searchEvents(spaceId, text)
        .then((found) => {
          setError(null);
          setResults(found);
        })
        .catch((e) => setError(toMessage(e)));
    }, 300);
    return () => clearTimeout(timer);
  }, [upcomingMode, spaceId, query]);

  return (
    <Screen>
      <Stack.Screen options={{ title: upcomingMode ? 'これからの予定' : '予定を検索' }} />
      {!upcomingMode && (
        <TextField
          label="さがす言葉"
          placeholder="例：誕生日、映画、新宿"
          value={query}
          onChangeText={setQuery}
          autoFocus
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      )}
      <ErrorText message={error} />

      {upcomingMode && results?.length === 0 && (
        <EmptyState
          icon="calendar-clear-outline"
          title="これからの予定はありません"
          message="誕生日や記念日を登録すると、ここに「あと◯日」が出ます。"
        />
      )}
      {!upcomingMode && results?.length === 0 && (
        <AppText color="textTertiary">見つかりませんでした。</AppText>
      )}
      {!upcomingMode && results === null && (
        <AppText variant="small" color="textTertiary">
          予定の名前・場所・メモからさがします（新しい順に 50 件まで）。
        </AppText>
      )}

      {results !== null && results.length > 0 && <Rule thick />}
      <View style={styles.list}>
        {results?.map((o, i) => (
          <FadeInView key={o.key} index={i}>
            <EventRow occurrence={o} showDate />
          </FadeInView>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
});
