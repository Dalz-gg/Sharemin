import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { DueEditor, type Due } from '@/components/lists/due-editor';
import { WishCover } from '@/components/lists/wish-card';
import { enterPop, exitFade, PopIn, PressableScale } from '@/components/motion';
import { AppText, Button, Chip, ErrorText, Icon, IconButton, Loading, Screen, TextField } from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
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
  fetchWishPhotos,
  MAX_WISH_PHOTOS,
  saveWishPhotos,
  updateWish,
  useCoverUrls,
  type PhotoDraft,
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
  const [progress, setProgress] = useState<string | null>(null);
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
  /** 写真（並んだ順。1 枚目が表紙） */
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  /** 外した保存済みの写真（保存するときに消す） */
  const [removed, setRemoved] = useState<{ id: string; path: string }[]>([]);
  const urls = useCoverUrls(photos.map((p) => (p.kind === 'saved' ? p.path : null)));

  useEffect(() => {
    if (!params.wishId) return;
    const wishId = params.wishId;
    Promise.all([fetchWish(wishId), fetchWishPhotos(wishId)])
      .then(([loaded, savedPhotos]) => {
        if (!loaded) return;
        const drafts: PhotoDraft[] = savedPhotos.map((p) => ({ key: p.id, kind: 'saved', id: p.id, path: p.path }));
        setPhotos(drafts);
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
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [params.wishId]);

  async function pickPhotos() {
    const room = MAX_WISH_PHOTOS - photos.length;
    if (room <= 0) return notify('写真がいっぱいです', `写真は ${MAX_WISH_PHOTOS} 枚まで付けられます。`);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      orderedSelection: true,
      quality: 1,
    });
    if (result.canceled) return;
    const picked: PhotoDraft[] = result.assets
      .slice(0, room)
      .map((asset) => ({ key: Crypto.randomUUID(), kind: 'new', uri: asset.uri }));
    setPhotos((current) => [...current, ...picked]);
  }

  function removePhoto(index: number) {
    const target = photos[index];
    if (target.kind === 'saved') setRemoved((current) => [...current, { id: target.id, path: target.path }]);
    setPhotos((current) => current.filter((_, i) => i !== index));
  }

  /** 選んだ写真を 1 枚目（表紙）にする */
  function makeCover(index: number) {
    setPhotos((current) => [current[index], ...current.filter((_, i) => i !== index)]);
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

      const values = {
        category,
        custom_label: category === 'custom' ? customLabel.trim() : '',
        title: title.trim(),
        note: note.trim(),
        url: trimmedUrl,
        place_name: placeName.trim(),
        place_address: placeAddress.trim(),
        price: priceNumber,
        due_date: due.date,
        due_time: due.date ? due.time : null,
        someday: due.someday,
        remind_before: due.date ? due.remindBefore : null,
      };

      const onProgress = (done: number, total: number) =>
        setProgress(total > 0 ? `写真を保存中… ${done} / ${total}` : null);
      if (wish) {
        await updateWish(wish.id, values);
        await saveWishPhotos(spaceId, wish.id, photos, removed, onProgress);
        syncListReminders();
        router.back();
      } else {
        const created: Wish = await createWish(spaceId, values);
        try {
          await saveWishPhotos(spaceId, created.id, photos, [], onProgress);
        } catch (e) {
          // やりたいことは保存できたので、詳細を開いてからエラーを知らせる
          notify('写真の一部を保存できませんでした', toMessage(e));
        }
        syncListReminders();
        router.replace({ pathname: '/space/[spaceId]/wish/[wishId]', params: { spaceId, wishId: created.id } });
      }
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
      setProgress(null);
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
  const photoUri = (p: PhotoDraft) => (p.kind === 'new' ? p.uri : urls[p.path]);

  return (
    <Screen>
      <Stack.Screen options={{ title: isEdit ? 'やりたいことを編集' : 'やりたいことを追加' }} />

      {/* 写真（1 枚目が表紙） */}
      <View style={styles.field}>
        <View style={styles.labelRow}>
          <AppText variant="label" color="textSecondary">
            写真
          </AppText>
          <AppText variant="small" color="textTertiary">
            {photos.length} / {MAX_WISH_PHOTOS}枚・1 枚目が表紙になります
          </AppText>
        </View>
        <View style={[styles.cover, { borderColor: theme.border }]}>
          {photos[0] && photoUri(photos[0]) ? (
            <Image
              source={{ uri: photoUri(photos[0]) }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              accessibilityIgnoresInvertColors
            />
          ) : (
            <WishCover wish={{ category, cover_path: null }} url={undefined} iconSize={44} />
          )}
          {photos.length > 0 && (
            <View style={[styles.coverBadge, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Icon name="star" size={12} color="primary" />
              <AppText variant="small" color="primary">
                表紙
              </AppText>
            </View>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
          {photos.map((photo, index) => (
            <Animated.View
              key={photo.key}
              entering={enterPop()}
              exiting={exitFade}
              layout={LinearTransition.duration(220)}
              style={styles.thumbWrap}>
              <PressableScale
                scaleTo={0.94}
                accessibilityRole="button"
                accessibilityLabel={index === 0 ? '表紙の写真' : `${index + 1}枚目の写真を表紙にする`}
                onPress={() => index > 0 && makeCover(index)}
                style={[
                  styles.thumb,
                  {
                    borderColor: index === 0 ? theme.primary : theme.border,
                    backgroundColor: theme.surfaceMuted,
                  },
                ]}>
                {photoUri(photo) && (
                  <Image source={{ uri: photoUri(photo) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                )}
                {index === 0 && (
                  <PopIn style={[styles.thumbTag, { backgroundColor: theme.primary }]}>
                    <AppText variant="small" color="onPrimary">
                      表紙
                    </AppText>
                  </PopIn>
                )}
              </PressableScale>
              <View style={[styles.thumbRemove, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <IconButton
                  name="close"
                  label={`${index + 1}枚目の写真を外す`}
                  size={14}
                  color="textSecondary"
                  onPress={() => removePhoto(index)}
                />
              </View>
            </Animated.View>
          ))}
          {photos.length < MAX_WISH_PHOTOS && (
            <Animated.View layout={LinearTransition.duration(220)}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="写真を追加"
                onPress={pickPhotos}
                style={[styles.thumb, styles.addThumb, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                <Icon name="images-outline" size={22} color="primary" />
                <AppText variant="small" color="primary">
                  追加
                </AppText>
              </PressableScale>
            </Animated.View>
          )}
        </ScrollView>
        {photos.length > 1 && (
          <AppText variant="small" color="textTertiary">
            写真を押すと、その写真が表紙（1 枚目）になります。
          </AppText>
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

      <TextField
        label="メモ"
        value={note}
        onChangeText={setNote}
        placeholder="やりたい理由、持ち物など"
        multiline
        maxLength={2000}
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


      <ErrorText message={error} />
      {progress && (
        <AppText variant="small" color="textSecondary" style={styles.center}>
          {progress}
        </AppText>
      )}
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
    borderRadius: Radius.large,
    width: '100%',
    aspectRatio: 16 / 9,
    borderWidth: 1,
    overflow: 'hidden',
  },
  coverBadge: {
    borderRadius: Radius.pill,
    position: 'absolute',
    left: Spacing.two,
    top: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 2,
    borderWidth: 1,
  },
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.two },
  thumbs: { gap: Spacing.two + 2, paddingTop: Spacing.two, paddingRight: Spacing.two },
  thumbWrap: { width: 76, height: 76 },
  thumb: { borderRadius: Radius.small, width: 76, height: 76, borderWidth: 1.5, overflow: 'hidden' },
  thumbTag: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  thumbRemove: { borderRadius: Radius.round, position: 'absolute', top: -8, right: -8, borderWidth: 1 },
  addThumb: { borderRadius: Radius.small, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 2 },
  center: { textAlign: 'center' },
});
