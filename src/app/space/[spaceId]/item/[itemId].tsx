import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorText,
  Icon,
  Loading,
  Screen,
  TextField,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import {
  deleteItem,
  fetchItem,
  fetchList,
  formatDate,
  updateItem,
  type List,
  type ListItem,
} from '@/lib/lists';
import { useSpace } from '@/lib/space-context';

/** リストの 1 項目の詳細・編集 */
export default function ItemScreen() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const theme = useTheme();
  const userId = useUserId();
  const { members, memberName } = useSpace();

  const [item, setItem] = useState<ListItem | null>(null);
  const [list, setList] = useState<List | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 入力中の値
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [url, setUrl] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [price, setPrice] = useState('');
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetchItem(itemId)
      .then(async (loaded) => {
        if (!loaded) return;
        setItem(loaded);
        setTitle(loaded.title);
        setNote(loaded.note);
        setUrl(loaded.url);
        setPlaceName(loaded.place_name);
        setPrice(loaded.price === null ? '' : String(loaded.price));
        setDueDate(loaded.due_date);
        setAssigneeId(loaded.assignee_id);
        setDone(loaded.done);
        setList(await fetchList(loaded.list_id));
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [itemId]);

  async function save() {
    setError(null);
    if (!title.trim()) return setError('タイトルを入力してください。');
    const priceNumber = price.trim() === '' ? null : Number(price.replace(/[,，¥円\s]/g, ''));
    if (priceNumber !== null && (!Number.isInteger(priceNumber) || priceNumber < 0)) {
      return setError('値段は 0 以上の整数で入力してください。');
    }
    const trimmedUrl = url.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      return setError('リンクは http:// か https:// で始まる URL を入力してください。');
    }
    setBusy('save');
    try {
      await updateItem(itemId, {
        title: title.trim(),
        note: note.trim(),
        url: trimmedUrl,
        place_name: placeName.trim(),
        price: priceNumber,
        due_date: dueDate,
        assignee_id: assigneeId,
        done,
      });
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function remove() {
    if (!(await confirm('項目を削除', `「${item?.title}」を削除しますか？`, '削除する'))) return;
    setBusy('delete');
    try {
      await deleteItem(itemId);
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  if (loading) return <Loading />;
  if (!item || !list) {
    return <EmptyState icon="search-outline" title="項目が見つかりません" message="削除された可能性があります。" />;
  }

  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canDelete = item.created_by === userId || list.created_by === userId || isOwner;

  return (
    <Screen>
      {/* 完了の切り替え */}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        onPress={() => setDone((v) => !v)}
        style={[
          styles.doneToggle,
          { backgroundColor: done ? theme.primarySoft : theme.surface, borderColor: done ? theme.primary : theme.border },
        ]}>
        <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={done ? 'primary' : 'textTertiary'} />
        <AppText variant="heading" color={done ? 'primary' : 'textSecondary'}>
          {done ? '完了' : '未完了'}
        </AppText>
      </Pressable>

      <TextField label="タイトル" value={title} onChangeText={setTitle} maxLength={100} />

      {list.kind === 'wish' && (
        <>
          <TextField
            label="場所"
            value={placeName}
            onChangeText={setPlaceName}
            placeholder="例：伏見稲荷大社"
            maxLength={100}
          />
          <UrlField url={url} onChange={setUrl} />
        </>
      )}

      {list.kind === 'todo' && (
        <>
          <DateField label="期限" value={dueDate} onChange={setDueDate} />
          <View style={styles.field}>
            <AppText variant="label" color="textSecondary">
              担当
            </AppText>
            <View style={styles.chips}>
              <Chip
                label="なし"
                selected={assigneeId === null}
                onPress={() => setAssigneeId(null)}
              />
              {members.map((member) => (
                <Chip
                  key={member.user_id}
                  icon="person-outline"
                  label={member.profile?.display_name || '名前なし'}
                  selected={assigneeId === member.user_id}
                  onPress={() => setAssigneeId(member.user_id)}
                />
              ))}
            </View>
          </View>
        </>
      )}

      {list.kind === 'want' && (
        <>
          <TextField
            label="値段（円）"
            value={price}
            onChangeText={setPrice}
            keyboardType="number-pad"
            placeholder="例：3980"
            maxLength={10}
          />
          <UrlField url={url} onChange={setUrl} />
        </>
      )}

      <TextField label="メモ" value={note} onChangeText={setNote} multiline maxLength={1000} />

      <ErrorText message={error} />
      <Button title="保存する" onPress={save} loading={busy === 'save'} />
      {canDelete && (
        <Button title="削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
      )}

      <Card style={styles.history}>
        <HistoryLine icon="add-circle-outline" text={`${memberName(item.created_by)}が追加・${formatDateTime(item.created_at)}`} />
        {item.done && item.done_by && item.done_at && (
          <HistoryLine
            icon="checkmark-circle-outline"
            text={`${memberName(item.done_by)}が完了・${formatDateTime(item.done_at)}`}
          />
        )}
      </Card>
    </Screen>
  );
}

function UrlField({ url, onChange }: { url: string; onChange: (url: string) => void }) {
  const valid = /^https?:\/\//i.test(url.trim());
  return (
    <View style={styles.field}>
      <TextField
        label="リンク"
        value={url}
        onChangeText={onChange}
        placeholder="https://"
        autoCapitalize="none"
        keyboardType="url"
        maxLength={500}
      />
      {valid && (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(url.trim())} style={styles.openLink}>
          <Icon name="open-outline" size={14} color="primary" />
          <AppText variant="label" color="primary">
            リンクを開く
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

function HistoryLine({ icon, text }: { icon: 'add-circle-outline' | 'checkmark-circle-outline'; text: string }) {
  return (
    <View style={styles.historyLine}>
      <Icon name={icon} size={14} color="textTertiary" />
      <AppText variant="small" color="textSecondary">
        {text}
      </AppText>
    </View>
  );
}

function formatDateTime(iso: string) {
  const date = new Date(iso);
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `${formatDate(key)} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  doneToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
  },
  field: { gap: Spacing.one + 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  openLink: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, alignSelf: 'flex-start' },
  history: { gap: Spacing.one },
  historyLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
});
