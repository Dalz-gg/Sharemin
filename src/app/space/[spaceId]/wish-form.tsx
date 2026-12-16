import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { DueEditor, type Due } from '@/components/lists/due-editor';
import { WishCover } from '@/components/lists/wish-card';
import { AppText, Button, Chip, ErrorText, Icon, Loading, Screen, TextField } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { syncListReminders } from '@/lib/list-reminders';
import { isWebUrl } from '@/lib/lists';
import { requestReminderPermission } from '@/lib/reminders';
import { useSpace } from '@/lib/space-context';
import {
  createWish,
  deleteWish,
  fetchWish,
  removeCover,
  updateWish,
  uploadCover,
  useCoverUrls,
  WishCategories,
  WishCategoryOrder,
  type Wish,
  type WishCategory,
} from '@/lib/wishes';

/** やりたいことを追加する・編集する画面（wishId があれば編集） */
export default function WishFormScreen() {
  const params = useLocalSearchParams<{ wishId?: string; category?: WishCategory }>();
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, members } = useSpace();
  const isEdit = Boolean(params.wishId);

  const [wish, setWish] = useState<Wish | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState<WishCategory>(
    params.category && params.category in WishCategories ? params.category : 'do',
  );
  const [customLabel, setCustomLabel] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [url, setUrl] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [placeAddress, setPlaceAddress] = useState('');
  const [price, setPrice] = useState('');
  const [due, setDue] = useState<Due>({ date: null, time: null, someday: false, remindBefore: null });
  /** 保存されている表紙（外したら null） */
  const [coverPath, setCoverPath] = useState<string | null>(null);
  /** 新しく選んだ画像（まだ上げていない） */
  const [pickedUri, setPickedUri] = useState<string | null>(null);
  const urls = useCoverUrls([coverPath]);

  useEffect(() => {
    if (!params.wishId) return;
    fetchWish(params.wishId)
      .then((loaded) => {
        if (!loaded) return;
        setWish(loaded);
        setCategory(loaded.category);
        setCustomLabel(loaded.custom_label);
        setTitle(loaded.title);
        setNote(loaded.note);
        setUrl(loaded.url);
        setPlaceName(loaded.place_name);
        setPlaceAddress(loaded.place_address);
        setPrice(loaded.price === null ? '' : String(loaded.price));
        setDue({
          date: loaded.due_date,
          time: loaded.due_time?.slice(0, 5) ?? null,
          someday: loaded.someday,
          remindBefore: loaded.remind_before,
        });
        setCoverPath(loaded.cover_path);
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [params.wishId]);

  async function pickCover() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (result.canceled || !result.assets[0]) return;
    setPickedUri(result.assets[0].uri);
  }

  function clearCover() {
    setPickedUri(null);
    setCoverPath(null);
  }

  async function save() {
    setError(null);
    if (!title.trim()) return setError('タイトルを入力してください。');
    if (category === 'custom' && !customLabel.trim()) return setError('「○○たい」の名前を入力してください。');
    const priceNumber = price.trim() === '' ? null : Number(price.replace(/[,，¥円\s]/g, ''));
    if (priceNumber !== null && (!Number.isInteger(priceNumber) || priceNumber < 0)) {
      return setError('値段は 0 以上の整数で入力してください。');
    }
    const trimmedUrl = url.trim();
    if (trimmedUrl && !isWebUrl(trimmedUrl)) {
      return setError('リンクは http:// か https:// で始まる URL を入力してください。');
    }

    setBusy('save');
    try {
      if (due.remindBefore !== null && Platform.OS !== 'web') {
        const granted = await requestReminderPermission();
        if (!granted) notify('通知が許可されていません', '設定アプリで、このアプリの通知を許可してください。');
      }

      let nextCover = coverPath;
      if (pickedUri) nextCover = await uploadCover(spaceId, pickedUri);

      const values = {
        category,
        custom_label: category === 'custom' ? customLabel.trim() : '',
        title: title.trim(),
        note: note.trim(),
        url: trimmedUrl,
        place_name: placeName.trim(),
        place_address: placeAddress.trim(),
        price: priceNumber,
        cover_path: nextCover,
        due_date: due.date,
        due_time: due.date ? due.time : null,
        someday: due.someday,
        remind_before: due.date ? due.remindBefore : null,
      };

      if (wish) {
        try {
          await updateWish(wish.id, values);
        } catch (e) {
          if (pickedUri && nextCover) await removeCover(nextCover);
          throw e;
        }
        // 前の表紙は消す
        if (wish.cover_path && wish.cover_path !== nextCover) await removeCover(wish.cover_path);
        syncListReminders();
        router.back();
      } else {
        let created: Wish;
        try {
          created = await createWish(spaceId, values);
        } catch (e) {
          if (nextCover) await removeCover(nextCover);
          throw e;
        }
        syncListReminders();
        router.replace({ pathname: '/space/[spaceId]/wish/[wishId]', params: { spaceId, wishId: created.id } });
      }
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function remove() {
    if (!wish) return;
    if (!(await confirm('やりたいことを削除', `「${wish.title}」を削除しますか？`, '削除する'))) return;
    setBusy('delete');
    try {
      await deleteWish(wish);
      syncListReminders();
      router.dismissTo({ pathname: '/space/[spaceId]/lists', params: { spaceId } });
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  if (loading) return <Loading />;

  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canDelete = wish !== null && (wish.created_by === userId || isOwner);
  const showPrice = category === 'buy' || price.trim() !== '';
  const previewUrl = pickedUri ?? (coverPath ? urls[coverPath] : undefined);

  return (
    <Screen>
      <Stack.Screen options={{ title: isEdit ? 'やりたいことを編集' : 'やりたいことを追加' }} />

      {/* 表紙 */}
      <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          表紙の画像
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="表紙の画像を選ぶ"
          onPress={pickCover}
          style={[styles.cover, { borderColor: theme.border }]}>
          {pickedUri ? (
            <Image source={{ uri: pickedUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <WishCover wish={{ category, cover_path: coverPath }} url={previewUrl} iconSize={44} />
          )}
          <View style={[styles.coverBadge, { backgroundColor: theme.surface }]}>
            <Icon name="image-outline" size={14} color="primary" />
            <AppText variant="small" color="primary">
              {previewUrl ? '画像を変える' : '画像を選ぶ'}
            </AppText>
          </View>
        </Pressable>
        {previewUrl && (
          <Pressable accessibilityRole="button" onPress={clearCover} style={styles.clear}>
            <Icon name="close-circle-outline" size={14} color="textSecondary" />
            <AppText variant="small" color="textSecondary">
              画像を外す
            </AppText>
          </Pressable>
        )}
      </View>

      {/* 種類 */}
      <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          種類
        </AppText>
        <View style={styles.chips}>
          {WishCategoryOrder.map((value) => (
            <Chip
              key={value}
              icon={WishCategories[value].icon}
              label={WishCategories[value].label}
              selected={category === value}
              onPress={() => setCategory(value)}
            />
          ))}
        </View>
      </View>
      {category === 'custom' && (
        <TextField
          label="「○○たい」の名前"
          value={customLabel}
          onChangeText={setCustomLabel}
          placeholder="例：泳ぎたい"
          maxLength={20}
        />
      )}

      <TextField
        label="タイトル"
        value={title}
        onChangeText={setTitle}
        placeholder={WishCategories[category].placeholder}
        maxLength={100}
        autoFocus={!isEdit}
      />

      <DueEditor
        value={due}
        onChange={setDue}
        allowSomeday
        remindHint="スペースのみんなのスマホに通知が届きます。"
      />

      <TextField
        label="場所の名前"
        value={placeName}
        onChangeText={setPlaceName}
        placeholder="例：伏見稲荷大社"
        maxLength={100}
      />
      <TextField
        label="住所（なくても大丈夫）"
        value={placeAddress}
        onChangeText={setPlaceAddress}
        placeholder="例：京都市伏見区深草藪之内町68"
        hint="場所を入れると、詳細の画面に Google マップが出ます。"
        maxLength={200}
      />

      {showPrice && (
        <TextField
          label="値段（円）"
          value={price}
          onChangeText={setPrice}
          keyboardType="number-pad"
          placeholder="例：3980"
          maxLength={10}
        />
      )}

      <TextField
        label="リンク"
        value={url}
        onChangeText={setUrl}
        placeholder="https://"
        autoCapitalize="none"
        keyboardType="url"
        maxLength={500}
      />

      <TextField
        label="くわしく"
        value={note}
        onChangeText={setNote}
        placeholder="やりたい理由、持ち物、メモなど"
        multiline
        maxLength={2000}
      />

      <ErrorText message={error} />
      <Button title={isEdit ? '保存する' : '追加する'} onPress={save} loading={busy === 'save'} />
      {canDelete && (
        <Button title="削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one + 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  cover: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: Radius.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  coverBadge: {
    position: 'absolute',
    right: Spacing.two,
    bottom: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  clear: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
});
