import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeInView, PressableScale } from '@/components/motion';
import { StoredImage } from '@/components/photo-grid';
import { AppText, Button, EmptyState, ErrorText, Icon, IconButton, Loading, Screen } from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchAlbums, formatDotDate, subscribeToSpaceAlbums, usePhotoUrls, type AlbumSummary } from '@/lib/albums';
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
                  index={i}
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

/** 少しずつ傾けて、机に置いた写真のように見せる */
const TILTS = ['-1deg', '0.8deg', '0.6deg', '-0.8deg'];

function AlbumCard({
  album,
  width,
  url,
  index,
  onPress,
}: {
  album: AlbumSummary;
  width: number;
  url: string | undefined;
  index: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const imageSize = width - FRAME * 2 - 2;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${album.title}、${album.photo_count}枚`}
      onPress={onPress}
      style={[
        styles.card,
        { width, backgroundColor: theme.surface, borderColor: theme.border, transform: [{ rotate: TILTS[index % TILTS.length] }] },
      ]}>
      {album.cover_thumb_path ? (
        <StoredImage path={album.cover_thumb_path} url={url} style={{ width: imageSize, height: imageSize }} />
      ) : (
        <View style={[styles.emptyCover, { width: imageSize, height: imageSize, backgroundColor: theme.surfaceMuted }]}>
          <Icon name="images-outline" size={28} color="textTertiary" />
        </View>
      )}
      <View style={styles.cardText}>
        <AppText variant="heading" numberOfLines={1}>
          {album.title}
        </AppText>
        <View style={styles.metaRow}>
          <AppText variant="meta" color="primary">
            {String(album.photo_count).padStart(2, '0')} PHOTOS
          </AppText>
          {!!album.last_photo_at && (
            <AppText variant="meta" color="textSecondary">
              {formatDotDate(album.last_photo_at)}
            </AppText>
          )}
        </View>
      </View>
    </PressableScale>
  );
}

/** 写真のまわりの白いふち */
const FRAME = Spacing.one;

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, paddingTop: Spacing.one },
  card: { borderRadius: Radius.large, overflow: 'hidden', borderWidth: 1, padding: FRAME },
  emptyCover: { alignItems: 'center', justifyContent: 'center' },
  cardText: { paddingTop: Spacing.two, paddingHorizontal: Spacing.one, paddingBottom: Spacing.one, gap: Spacing.half },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.one, flexWrap: 'wrap' },
});
