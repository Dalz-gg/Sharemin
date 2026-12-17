import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeInView, PressableScale } from '@/components/motion';
import { StoredImage } from '@/components/photo-grid';
import { AppText, Button, EmptyState, ErrorText, Icon, IconButton, Loading, Screen } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchAlbums, formatPhotoDate, subscribeToSpaceAlbums, usePhotoUrls, type AlbumSummary } from '@/lib/albums';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

/** スペースのアルバム一覧（2 列のカード） */
export default function AlbumsScreen() {
  const { spaceId } = useSpace();
  const [albums, setAlbums] = useState<AlbumSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);

  const load = useCallback(async () => {
    try {
      setAlbums(await fetchAlbums(spaceId));
      setError(null);
    } catch (e) {
      setError(toMessage(e));
      setAlbums((current) => current ?? []);
    }
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => subscribeToSpaceAlbums(spaceId, load), [spaceId, load]);

  const urls = usePhotoUrls((albums ?? []).map((a) => a.cover_thumb_path));
  const openForm = () => router.push({ pathname: '/space/[spaceId]/album-form', params: { spaceId } });
  const cardWidth = width ? Math.floor((width - Spacing.three) / 2) : 0;

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: 'アルバム',
          headerRight: () => <IconButton name="add" label="アルバムを作る" onPress={openForm} />,
        }}
      />
      <ErrorText message={error} />
      {albums === null ? (
        <Loading />
      ) : albums.length === 0 ? (
        <EmptyState
          icon="images-outline"
          title="アルバムはまだありません"
          message="旅行やイベントごとにアルバムを作って、みんなの写真を集めましょう。"
          action={<Button title="アルバムを作る" icon="add" onPress={openForm} />}
        />
      ) : (
        <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {cardWidth > 0 &&
            albums.map((album, i) => (
              <FadeInView key={album.id} index={i}>
                <AlbumCard
                  album={album}
                  width={cardWidth}
                  url={album.cover_thumb_path ? urls[album.cover_thumb_path] : undefined}
                  onPress={() =>
                    router.push({ pathname: '/space/[spaceId]/album/[albumId]', params: { spaceId, albumId: album.id } })
                  }
                />
              </FadeInView>
            ))}
        </View>
      )}
    </Screen>
  );
}

function AlbumCard({
  album,
  width,
  url,
  onPress,
}: {
  album: AlbumSummary;
  width: number;
  url: string | undefined;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${album.title}、${album.photo_count}枚`}
      onPress={onPress}
      style={{ width }}>
      {album.cover_thumb_path ? (
        <StoredImage path={album.cover_thumb_path} url={url} style={[styles.cover, { height: width }]} />
      ) : (
        <View style={[styles.cover, styles.emptyCover, { height: width, backgroundColor: theme.primarySoft }]}>
          <Icon name="images-outline" size={32} color="primary" />
        </View>
      )}
      <View style={styles.cardText}>
        <AppText variant="heading" numberOfLines={1}>
          {album.title}
        </AppText>
        <AppText variant="small" color="textSecondary" numberOfLines={1}>
          {album.photo_count}枚
          {album.last_photo_at ? `・${formatPhotoDate(album.last_photo_at)}` : ''}
        </AppText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  cover: { width: '100%', borderRadius: Radius.large },
  emptyCover: { alignItems: 'center', justifyContent: 'center' },
  cardText: { paddingTop: Spacing.two, gap: Spacing.half },
});
