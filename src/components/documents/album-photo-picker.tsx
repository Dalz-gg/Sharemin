/** スペースのアルバムから写真を選ぶ（ノートに貼るため） */
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, EmptyState, ErrorText, Icon, IconButton, Loading } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchAlbums, fetchPhotos, usePhotoUrls, type AlbumSummary, type Photo } from '@/lib/albums';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

export function AlbumPhotoPicker({
  visible,
  limit,
  onClose,
  onPick,
}: {
  visible: boolean;
  /** 選べる枚数 */
  limit: number;
  onClose: () => void;
  onPick: (photos: Photo[]) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { spaceId } = useSpace();
  const [albums, setAlbums] = useState<AlbumSummary[] | null>(null);
  const [album, setAlbum] = useState<AlbumSummary | null>(null);
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [picked, setPicked] = useState<Photo[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    fetchAlbums(spaceId)
      .then((list) => active && setAlbums(list))
      .catch((e) => active && setError(toMessage(e)));
    return () => {
      active = false;
    };
  }, [visible, spaceId]);

  useEffect(() => {
    if (!album) return;
    let active = true;
    fetchPhotos(album.id)
      .then((list) => active && setPhotos(list))
      .catch((e) => active && setError(toMessage(e)));
    return () => {
      active = false;
    };
  }, [album]);

  const urls = usePhotoUrls([
    ...(albums ?? []).map((a) => a.cover_thumb_path),
    ...(photos ?? []).map((p) => p.thumb_path),
  ]);

  function close() {
    setAlbum(null);
    setPhotos(null);
    setPicked([]);
    setError(null);
    onClose();
  }

  function toggle(photo: Photo) {
    setPicked((current) => {
      if (current.some((p) => p.id === photo.id)) return current.filter((p) => p.id !== photo.id);
      if (limit <= 1) return [photo];
      if (current.length >= limit) return current;
      return [...current, photo];
    });
  }

  function done() {
    onPick(picked);
    close();
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} presentationStyle="pageSheet">
      <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={[styles.header, { borderColor: theme.border }]}>
          {album ? (
            <IconButton name="chevron-back" label="アルバム一覧へ" onPress={() => { setAlbum(null); setPhotos(null); }} />
          ) : (
            <View style={styles.headerSide} />
          )}
          <AppText variant="heading" style={styles.title} numberOfLines={1}>
            {album ? album.title : 'アルバムから選ぶ'}
          </AppText>
          <IconButton name="close" label="閉じる" onPress={close} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <ErrorText message={error} />
          {!album ? (
            albums === null ? (
              <Loading />
            ) : albums.length === 0 ? (
              <EmptyState icon="images-outline" title="アルバムがありません" message="ホームの「アルバム」から写真を追加できます。" />
            ) : (
              <View style={styles.grid}>
                {albums.map((a) => (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    onPress={() => setAlbum(a)}
                    style={({ pressed }) => [styles.albumCell, { opacity: pressed ? 0.7 : 1 }]}>
                    <View style={[styles.albumCover, { backgroundColor: theme.surfaceMuted }]}>
                      {a.cover_thumb_path && urls[a.cover_thumb_path] ? (
                        <Image source={{ uri: urls[a.cover_thumb_path] }} contentFit="cover" style={StyleSheet.absoluteFill} />
                      ) : (
                        <Icon name="images-outline" size={28} color="textTertiary" />
                      )}
                    </View>
                    <AppText variant="label" numberOfLines={1}>
                      {a.title}
                    </AppText>
                    <AppText variant="small" color="textTertiary">
                      {a.photo_count}枚
                    </AppText>
                  </Pressable>
                ))}
              </View>
            )
          ) : photos === null ? (
            <Loading />
          ) : photos.length === 0 ? (
            <EmptyState icon="image-outline" title="写真がありません" message="このアルバムにはまだ写真がありません。" />
          ) : (
            <View style={styles.photoGrid}>
              {photos.map((photo) => {
                const order = picked.findIndex((p) => p.id === photo.id);
                return (
                  <Pressable
                    key={photo.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: order >= 0 }}
                    onPress={() => toggle(photo)}
                    style={[styles.photoCell, { backgroundColor: theme.surfaceMuted }]}>
                    {urls[photo.thumb_path] && (
                      <Image source={{ uri: urls[photo.thumb_path] }} contentFit="cover" style={StyleSheet.absoluteFill} />
                    )}
                    {order >= 0 && (
                      <View style={[StyleSheet.absoluteFill, styles.pickedOverlay, { borderColor: theme.primary }]}>
                        <View style={[styles.pickedBadge, { backgroundColor: theme.primary }]}>
                          <AppText variant="label" color="onPrimary">
                            {order + 1}
                          </AppText>
                        </View>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        {album && (
          <View style={styles.footer}>
            <AppText variant="small" color="textSecondary">
              {limit > 1 ? `${picked.length} / ${limit} 枚を選択中` : '1 枚選んでください'}
            </AppText>
            <Button title="この写真を使う" icon="checkmark" onPress={done} disabled={picked.length === 0} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerSide: { width: 40 },
  title: { flex: 1, textAlign: 'center' },
  content: { padding: Spacing.three, gap: Spacing.three, flexGrow: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  albumCell: { width: '47%', gap: Spacing.half },
  albumCover: {
    aspectRatio: 1,
    borderRadius: Radius.medium,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  photoCell: { width: '32.6%', aspectRatio: 1, overflow: 'hidden' },
  pickedOverlay: { borderRadius: Radius.small, borderWidth: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
  pickedBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: Spacing.three, gap: Spacing.two },
});
