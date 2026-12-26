import { AlbumsView } from '@/components/albums/albums-view';
import { Screen } from '@/components/ui';

/** アルバムのタブ */
export default function AlbumTab() {
  return (
    <Screen>
      <AlbumsView showCreate />
    </Screen>
  );
}
