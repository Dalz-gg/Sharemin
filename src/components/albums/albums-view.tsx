import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeInView, PressableScale } from '@/components/motion';
import { StoredImage } from '@/components/photo-grid';
import { AppText, Button, EmptyState, ErrorText, Icon, Loading } from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchAlbums, formatDotDate, subscribeToSpaceAlbums, usePhotoUrls, type AlbumSummary } from '@/lib/albums';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

export function openAlbumForm(spaceId: string) {
  router.push({ pathname: '/space/[spaceId]/album-form', params: { spaceId } });
}

/**
 * スペースのアルバム一覧（2 列のカード）
 * 下のタブの「アルバム」と、ほかの画面から開くアルバム一覧の両方で使う。showCreate なら上に「作る」ボタン
 */
export function AlbumsView({ showCreate = false }: { showCreate?: boolean }) {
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
  const openForm = () => openAlbumForm(spaceId);
  const cardWidth = width ? Math.floor((width - Spacing.three) / 2) : 0;

  return (
    <>
      {showCreate && albums !== null && albums.length > 0 && (
        <View style={styles.createRow}>
          <Button title="アルバムを作る" icon="add" variant="secondary" compact onPress={openForm} />
        </View>
      )}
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
    </>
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
  const imageSize = width - FRAME * 2 - 2;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${album.title}、${album.photo_count}枚`}
      onPress={onPress}
      style={[
        styles.card,
        { width, backgroundColor: theme.surface, borderColor: theme.border },
      ]}>
      {album.cover_thumb_path ? (
        <StoredImage
          path={album.cover_thumb_path}
          url={url}
          style={[styles.cover, { width: imageSize, height: imageSize }]}
        />
      ) : (
        <View
          style={[styles.cover, styles.emptyCover, { width: imageSize, height: imageSize, backgroundColor: theme.surfaceMuted }]}>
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

/** 写真のまわりのふち */
const FRAME = Spacing.two;

const styles = StyleSheet.create({
  createRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, paddingTop: Spacing.one },
  // カードは large、中の写真は small の角丸。枠は細く、影は付けない
  card: { borderRadius: Radius.large, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, padding: FRAME },
  cover: { borderRadius: Radius.small, overflow: 'hidden' },
  emptyCover: { alignItems: 'center', justifyContent: 'center' },
  cardText: { paddingTop: Spacing.two, paddingHorizontal: Spacing.one, paddingBottom: Spacing.one, gap: Spacing.half },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.one, flexWrap: 'wrap' },
});
