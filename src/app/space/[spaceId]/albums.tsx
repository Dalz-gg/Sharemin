import { Stack } from 'expo-router';

import { AlbumsView, openAlbumForm } from '@/components/albums/albums-view';
import { IconButton, Screen } from '@/components/ui';
import { useSpace } from '@/lib/space-context';

/** アルバム一覧（ほかの画面から開くとき） */
export default function AlbumsScreen() {
  const { spaceId } = useSpace();
  return (
    <Screen>
      <Stack.Screen
        options={{
          title: 'アルバム',
          headerRight: () => <IconButton name="add" label="アルバムを作る" onPress={() => openAlbumForm(spaceId)} />,
        }}
      />
      <AlbumsView />
    </Screen>
  );
}
