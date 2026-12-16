import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { AppText, Button, ErrorText, Loading, Screen, SegmentedControl, TextField } from '@/components/ui';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import {
  createList,
  deleteList,
  fetchList,
  ListKinds,
  updateList,
  type List,
  type ListKind,
  type Visibility,
} from '@/lib/lists';
import { useSpace } from '@/lib/space-context';

/** リストを作る・名前や公開範囲を変える画面（listId があれば編集） */
export default function ListFormScreen() {
  const params = useLocalSearchParams<{ kind?: ListKind; listId?: string }>();
  const userId = useUserId();
  const { spaceId, members } = useSpace();
  const [list, setList] = useState<List | null>(null);
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('space');
  const [loading, setLoading] = useState(Boolean(params.listId));
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.listId) return;
    fetchList(params.listId)
      .then((loaded) => {
        setList(loaded);
        setTitle(loaded?.title ?? '');
        setVisibility(loaded?.visibility ?? 'space');
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [params.listId]);

  const kind: ListKind = list?.kind ?? params.kind ?? 'wish';
  const isEdit = Boolean(params.listId);
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canDelete = list !== null && (list.created_by === userId || isOwner);

  async function save() {
    setError(null);
    if (!title.trim()) return setError('リストの名前を入力してください。');
    setBusy('save');
    try {
      if (list) {
        await updateList(list.id, { title: title.trim(), visibility });
        router.back();
      } else {
        const created = await createList({ spaceId, kind, title: title.trim(), visibility, userId });
        router.replace({
          pathname: '/space/[spaceId]/list/[listId]',
          params: { spaceId, listId: created.id },
        });
      }
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function remove() {
    if (!list) return;
    const ok = await confirm('リストを削除', `「${list.title}」と、中の項目をすべて削除します。`, '削除する');
    if (!ok) return;
    setBusy('delete');
    try {
      await deleteList(list.id);
      router.dismissTo({ pathname: '/space/[spaceId]/lists', params: { spaceId } });
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  if (loading) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: isEdit ? 'リストを編集' : `${ListKinds[kind].label}のリスト` }} />
      <TextField
        label="リストの名前"
        value={title}
        onChangeText={setTitle}
        placeholder={ListKinds[kind].placeholder}
        maxLength={40}
        autoFocus={!isEdit}
      />

      <AppText variant="label" color="textSecondary">
        公開範囲
      </AppText>
      <SegmentedControl<Visibility>
        value={visibility}
        onChange={setVisibility}
        options={[
          { value: 'space', label: 'メンバー全員', icon: 'people-outline' },
          { value: 'private', label: '自分だけ', icon: 'lock-closed-outline' },
        ]}
      />
      <AppText variant="small" color="textTertiary">
        {visibility === 'space'
          ? 'スペースのメンバー全員が見て、追加・チェックできます。'
          : 'あなただけが見られます。あとから公開もできます。'}
      </AppText>

      <ErrorText message={error} />
      <Button title={isEdit ? '保存する' : '作成する'} onPress={save} loading={busy === 'save'} />
      {canDelete && (
        <Button
          title="リストを削除"
          variant="danger"
          icon="trash-outline"
          onPress={remove}
          loading={busy === 'delete'}
        />
      )}
    </Screen>
  );
}
