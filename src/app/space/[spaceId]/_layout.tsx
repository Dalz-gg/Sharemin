import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { Button, EmptyState, ErrorText, Loading, Screen } from '@/components/ui';
import { modalScreenOptions, useStackScreenOptions } from '@/hooks/use-screen-options';
import { clearLastSpaceId, writeLastSpaceId } from '@/lib/last-space';
import { SpaceProvider, useSpace } from '@/lib/space-context';

export default function SpaceLayout() {
  const { spaceId } = useLocalSearchParams<{ spaceId: string }>();
  return (
    <SpaceProvider key={spaceId} spaceId={spaceId}>
      <SpaceStack />
    </SpaceProvider>
  );
}

function SpaceStack() {
  const { space, spaceId, isLoading, error } = useSpace();
  const screenOptions = useStackScreenOptions();

  // 開けたスペースを覚えておく（次にアプリを開いたとき、ここから始める）。開けなかったら忘れる
  useEffect(() => {
    if (isLoading) return;
    if (space) writeLastSpaceId(space.id);
    else clearLastSpaceId(spaceId);
  }, [isLoading, space, spaceId]);

  if (isLoading) return <Loading />;

  // スペースが見つからない（削除された・外された・URL が違う）とき
  if (!space) {
    return (
      <Screen>
        <ErrorText message={error} />
        <EmptyState
          icon="search-outline"
          title="スペースが見つかりません"
          message="削除されたか、メンバーから外れた可能性があります。"
          action={<Button title="ほかのスペースへ" onPress={() => router.dismissTo('/')} />}
        />
      </Screen>
    );
  }

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: 'スペース設定' }} />
      <Stack.Screen name="switch" options={{ title: 'スペースを切り替える' }} />
      <Stack.Screen name="my-settings" options={{ title: '自分の設定' }} />
      <Stack.Screen name="wish/[wishId]" options={{ title: '' }} />
      <Stack.Screen name="wish-form" options={modalScreenOptions} />
      <Stack.Screen name="event-form" options={modalScreenOptions} />
      <Stack.Screen name="entry-detail" options={{ ...modalScreenOptions, title: '' }} />
      <Stack.Screen name="calendar-settings" options={{ title: 'カレンダーの設定' }} />
      <Stack.Screen name="calendar-search" options={{ title: '' }} />
      <Stack.Screen name="chat/[conversationId]" options={{ title: '' }} />
      <Stack.Screen name="talk-new" options={{ ...modalScreenOptions, title: '新しいトーク' }} />
      <Stack.Screen name="doc/[docId]" options={{ title: '' }} />
      <Stack.Screen name="diary-form" options={{ ...modalScreenOptions, title: '' }} />
      <Stack.Screen name="memo/[memoId]" options={{ headerShown: false }} />
      <Stack.Screen name="albums" options={{ title: 'アルバム' }} />
      <Stack.Screen name="album/[albumId]" options={{ title: '' }} />
      <Stack.Screen name="album-form" options={modalScreenOptions} />
      <Stack.Screen name="photo/[photoId]" options={{ title: '' }} />
    </Stack>
  );
}
