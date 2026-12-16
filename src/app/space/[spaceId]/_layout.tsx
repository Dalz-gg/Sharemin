import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button, EmptyState, ErrorText, Loading, Screen } from '@/components/ui';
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

  if (isLoading) return <Loading />;

  // スペースが見つからない（削除された・外された・URL が違う）とき
  if (!space) {
    return (
      <Screen>
        <ErrorText message={error} />
        <EmptyState
          emoji="🔍"
          title="スペースが見つかりません"
          message="削除されたか、メンバーから外れた可能性があります。"
          action={<Button title="スペース一覧へ" onPress={() => router.dismissTo('/')} />}
        />
      </Screen>
    );
  }

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: 'スペース設定' }} />
    </Stack>
  );
}
