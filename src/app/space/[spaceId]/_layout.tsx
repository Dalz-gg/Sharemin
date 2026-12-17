import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button, EmptyState, ErrorText, Loading, Screen } from '@/components/ui';
import { useStackScreenOptions } from '@/hooks/use-screen-options';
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
  const { space, isLoading, error } = useSpace();
  const screenOptions = useStackScreenOptions();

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
          action={<Button title="スペース一覧へ" onPress={() => router.dismissTo('/')} />}
        />
      </Screen>
    );
  }

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: 'スペース設定' }} />
      <Stack.Screen name="wish/[wishId]" options={{ title: '' }} />
      <Stack.Screen name="wish-form" options={{ presentation: 'modal' }} />
      <Stack.Screen name="event-form" options={{ presentation: 'modal' }} />
      <Stack.Screen name="calendar-settings" options={{ title: 'カレンダーの設定' }} />
      <Stack.Screen name="calendar-search" options={{ title: '' }} />
      <Stack.Screen name="chat/[conversationId]" options={{ title: '' }} />
      <Stack.Screen name="talk-new" options={{ presentation: 'modal', title: '新しいトーク' }} />
      <Stack.Screen name="doc/[docId]" options={{ title: '' }} />
      <Stack.Screen name="diary-form" options={{ presentation: 'modal', title: '' }} />
      <Stack.Screen name="memo/[memoId]" options={{ headerShown: false }} />
      <Stack.Screen name="albums" options={{ title: 'アルバム' }} />
      <Stack.Screen name="album/[albumId]" options={{ title: '' }} />
      <Stack.Screen name="album-form" options={{ presentation: 'modal' }} />
      <Stack.Screen name="photo/[photoId]" options={{ title: '' }} />
    </Stack>
  );
}
