import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { AppText, Button, ErrorText, Loading, Screen, TextField } from '@/components/ui';
import { createAlbum, deleteAlbum, fetchAlbum, updateAlbum, type Album } from '@/lib/albums';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

/** アルバムを作る・名前や説明を変える画面（albumId があれば編集） */
export default function AlbumFormScreen() {
  const params = useLocalSearchParams<{ albumId?: string }>();
  const userId = useUserId();
  const { spaceId, members } = useSpace();
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const [album, setAlbum] = useState<Album | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(Boolean(params.albumId));
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.albumId) return;
    fetchAlbum(params.albumId)
      .then((loaded) => {
        setAlbum(loaded);
        setTitle(loaded.title);
        setDescription(loaded.description);
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [params.albumId]);

  const isEdit = Boolean(params.albumId);
  const canManage = album !== null && (album.created_by === userId || isOwner);

  async function save() {
    setError(null);
    if (!title.trim()) return setError('アルバムの名前を入力してください。');
    setBusy('save');
    try {
      if (album) {
        await updateAlbum(album.id, { title: title.trim(), description: description.trim() });
        router.back();
      } else {
        const created = await createAlbum(spaceId, title, description);
        router.replace({ pathname: '/space/[spaceId]/album/[albumId]', params: { spaceId, albumId: created.id } });
      }
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function remove() {
    if (!album) return;
    const ok = await confirm(
      'アルバムを削除',
      `「${album.title}」と、中の写真・コメントをすべて削除します。元に戻せません。`,
      '削除する',
    );
    if (!ok) return;
    setBusy('delete');
    try {
      await deleteAlbum(album.id);
      router.dismissTo({ pathname: '/space/[spaceId]/albums', params: { spaceId } });
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  if (loading) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: isEdit ? 'アルバムを編集' : '新しいアルバム' }} />
      <TextField
        label="アルバムの名前"
        value={title}
        onChangeText={setTitle}
        placeholder="例：京都旅行 2026"
        maxLength={40}
        autoFocus={!isEdit}
      />
      <TextField
        label="説明（なくても大丈夫）"
        value={description}
        onChangeText={setDescription}
        placeholder="例：12月の3人旅行の写真"
        maxLength={200}
        multiline
      />
      <AppText variant="small" color="textTertiary">
        アルバムはスペースのメンバー全員が見て、写真を追加できます。
      </AppText>

      <ErrorText message={error} />
      <Button title={isEdit ? '保存する' : '作成する'} onPress={save} loading={busy === 'save'} />
      {isEdit && canManage && (
        <Button
          title="アルバムを削除"
          variant="danger"
          icon="trash-outline"
          onPress={remove}
          loading={busy === 'delete'}
        />
      )}
    </Screen>
  );
}
