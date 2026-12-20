import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { PhotoGrid } from '@/components/photo-grid';
import { AppText, Button, Card, EmptyState, ErrorText, IconButton, Loading, Rule, Screen } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  fetchAlbum,
  fetchLikes,
  fetchPhotos,
  formatDotDate,
  MAX_PHOTOS_PER_UPLOAD,
  subscribeToSpaceAlbums,
  uploadPhotos,
  type Album,
  type Photo,
  type PhotoLike,
} from '@/lib/albums';
import { useUserId } from '@/lib/auth';
import { notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

/** アルバムの中身（写真の一覧と、写真の追加） */
export default function AlbumScreen() {
  const { albumId } = useLocalSearchParams<{ albumId: string }>();
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();
  const [album, setAlbum] = useState<Album | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [likes, setLikes] = useState<PhotoLike[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const [loadedAlbum, loadedPhotos] = await Promise.all([fetchAlbum(albumId), fetchPhotos(albumId)]);
      setAlbum(loadedAlbum);
      setPhotos(loadedPhotos);
      setLikes(await fetchLikes(loadedPhotos.map((p) => p.id)));
      setError(null);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setLoading(false);
    }
  }, [albumId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => subscribeToSpaceAlbums(spaceId, load), [spaceId, load]);

  const likeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const like of likes) counts[like.photo_id] = (counts[like.photo_id] ?? 0) + 1;
    return counts;
  }, [likes]);

  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canManage = album !== null && (album.created_by === userId || isOwner);
  const uploading = progress !== null;

  async function addPhotos(source: 'library' | 'camera') {
    setError(null);
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        notify('カメラを使えません', '設定アプリで、このアプリのカメラの使用を許可してください。');
        return;
      }
      result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], exif: true, quality: 1 });
    } else {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_PHOTOS_PER_UPLOAD,
        orderedSelection: true,
        exif: true,
        quality: 1,
      });
    }
    if (result.canceled || !result.assets?.length) return;

    let assets = result.assets.filter((a) => a.type !== 'video');
    if (assets.length > MAX_PHOTOS_PER_UPLOAD) {
      notify('写真が多すぎます', `1 回に追加できるのは ${MAX_PHOTOS_PER_UPLOAD} 枚までです。最初の ${MAX_PHOTOS_PER_UPLOAD} 枚を追加します。`);
      assets = assets.slice(0, MAX_PHOTOS_PER_UPLOAD);
    }

    const { added, failed, firstError } = await uploadPhotos(spaceId, albumId, assets, (done, total) =>
      setProgress({ done, total }),
    );
    setProgress(null);
    if (added.length) setPhotos((current) => [...added.reverse(), ...current]);
    // 読み直してから失敗を知らせる（読み直しでエラー表示が消えないように）
    await load();
    if (failed) {
      setError(`${failed}枚の写真を追加できませんでした。${toMessage(firstError)}`);
    }
  }

  if (loading) return <Loading />;
  if (!album) {
    return (
      <Screen>
        <ErrorText message={error} />
        <EmptyState icon="images-outline" title="アルバムが見つかりません" message="削除された可能性があります。" />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen
        options={{
          // 大きな題名は画面の中に出すので、上の帯は「アルバム」だけにする
          title: 'アルバム',
          headerRight: canManage
            ? () => (
                <IconButton
                  name="ellipsis-horizontal"
                  label="アルバムを編集"
                  onPress={() =>
                    router.push({ pathname: '/space/[spaceId]/album-form', params: { spaceId, albumId } })
                  }
                />
              )
            : undefined,
        }}
      />

      <View style={styles.meta}>
        {/* 枚数・日付は等幅の英数字で小さく添える */}
        <View style={styles.metaRow}>
          <AppText variant="meta" color="primary">
            {String(photos.length).padStart(2, '0')} PHOTOS
          </AppText>
          <AppText variant="meta" color="textSecondary">
            {formatDotDate(album.created_at)}
          </AppText>
        </View>
        <AppText variant="display">{album.title}</AppText>
        {!!album.description && <AppText color="textSecondary">{album.description}</AppText>}
        <AppText variant="small" color="textTertiary">
          {memberName(album.created_by)}が作成
        </AppText>
        <Rule />
      </View>

      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            title="写真を追加"
            icon="images-outline"
            onPress={() => addPhotos('library')}
            disabled={uploading}
          />
        </View>
        {Platform.OS !== 'web' && (
          <View style={styles.action}>
            <Button
              title="撮影する"
              icon="camera-outline"
              variant="secondary"
              onPress={() => addPhotos('camera')}
              disabled={uploading}
            />
          </View>
        )}
      </View>

      {progress && (
        <Card style={styles.progressCard}>
          <View style={styles.metaRow}>
            <AppText variant="label" color="textSecondary">
              写真を追加しています…
            </AppText>
            <AppText variant="meta" color="textSecondary">
              {progress.done} / {progress.total}
            </AppText>
          </View>
          <View style={[styles.track, { backgroundColor: theme.surfaceMuted }]}>
            <View
              style={[
                styles.bar,
                {
                  backgroundColor: theme.primary,
                  width: `${Math.round((progress.done / Math.max(progress.total, 1)) * 100)}%`,
                },
              ]}
            />
          </View>
        </Card>
      )}

      <ErrorText message={error} />

      {photos.length === 0 && !uploading ? (
        <EmptyState
          icon="image-outline"
          title="写真はまだありません"
          message="「写真を追加」から、思い出の写真をみんなで集めましょう。"
        />
      ) : (
        <PhotoGrid
          photos={photos}
          likeCounts={likeCounts}
          onPress={(photo) =>
            router.push({ pathname: '/space/[spaceId]/photo/[photoId]', params: { spaceId, photoId: photo.id } })
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { gap: Spacing.one },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1 },
  progressCard: { gap: Spacing.two },
  track: { height: 6, borderRadius: Radius.pill, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: Radius.pill },
});
