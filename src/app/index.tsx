import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeInView } from '@/components/motion';
import { AppText, Button, EmptyState, ErrorText, IconButton, Loading, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { toMessage } from '@/lib/errors';
import { readLastSpaceId } from '@/lib/last-space';
import { fetchMySpaces } from '@/lib/spaces';

/**
 * アプリを開いたときの最初の画面。
 * 前回開いていたスペース（なければ最初のスペース）へそのまま進む。
 * スペースが 1 つもないときだけ、作る・参加するの案内を出す。
 * スペースの切り替えは「設定」の中にある。
 */
export default function StartScreen() {
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const spaces = await fetchMySpaces();
      if (!spaces.length) {
        setEmpty(true);
        return;
      }
      const last = readLastSpaceId();
      const target = spaces.find((s) => s.id === last) ?? spaces[0];
      router.replace({ pathname: '/space/[spaceId]', params: { spaceId: target.id } });
    } catch (e) {
      setError(toMessage(e));
    }
  }, []);

  // この画面に戻ってくるたびに確かめ直す
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!empty && !error) return <Loading />;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton name="settings-outline" label="設定" onPress={() => router.push('/profile')} />
          ),
        }}
      />
      <Screen>
        <ErrorText message={error} />
        {error && <Button title="もう一度読み込む" variant="secondary" onPress={load} />}
        {empty && (
          <FadeInView style={styles.welcome}>
            <AppText variant="display">ようこそ</AppText>
            <EmptyState
              icon="people-outline"
              title="まだスペースがありません"
              message="スペースを作って友達を招待するか、もらった招待コードで参加しましょう。"
            />
            <View style={styles.actions}>
              <Button title="スペースを作る" icon="add" onPress={() => router.push('/new-space')} />
              <Button
                title="招待コードで参加"
                icon="enter-outline"
                variant="secondary"
                onPress={() => router.push('/join')}
              />
            </View>
          </FadeInView>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  welcome: { gap: Spacing.three },
  actions: { gap: Spacing.two },
});
