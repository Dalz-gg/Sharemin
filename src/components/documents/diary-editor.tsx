/**
 * 日記を書く・書き直す
 * 気分（必ず選ぶ）→ 日記の本文（非公開にもできる）→ 写真、の順に並べます。
 * 気分は、本文を非公開にしていてもメンバーに見えます。
 */
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MoodPicker } from '@/components/mood-mark';
import { AppText, ErrorText, Icon, SectionTitle } from '@/components/ui';
import { hardShadow, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { usePhotoUrls } from '@/lib/albums';
import { useUserId } from '@/lib/auth';
import { diaryPhotos, MAX_DIARY_PHOTOS } from '@/lib/diary';
import {
  createDocument,
  findMyDiary,
  isDuplicateDiary,
  isMoodKey,
  updateDocument,
  type Document,
  type MoodKey,
} from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { formatDate } from '@/lib/lists';
import type { PhotoRef } from '@/lib/note-design';
import { pickNotePhotos, removeNotePhotos } from '@/lib/note-photos';
import { useSpace } from '@/lib/space-context';

export function DiaryEditor({ doc, date }: { doc: Document | null; date: string }) {
  const theme = useTheme();
  const type = useTypography();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const { spaceId } = useSpace();
  const [mood, setMood] = useState<MoodKey | null>(doc && isMoodKey(doc.mood) ? doc.mood : null);
  const [body, setBody] = useState(doc?.body ?? '');
  const [hidden, setHidden] = useState(doc ? doc.visibility === 'private' : false);
  const [photos, setPhotos] = useState<PhotoRef[]>(diaryPhotos(doc));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = usePhotoUrls(photos.map((p) => p.thumb ?? p.path));
  const diaryDate = doc?.diary_date ?? date;

  async function addPhotos() {
    setError(null);
    setUploading(true);
    try {
      const result = await pickNotePhotos(spaceId, MAX_DIARY_PHOTOS - photos.length, () => undefined);
      setPhotos((current) => [...current, ...result.added].slice(0, MAX_DIARY_PHOTOS));
      if (result.failed) setError(`${result.failed}枚の写真を追加できませんでした。${toMessage(result.firstError)}`);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!mood) return setError('今日の気分を選んでください。');
    setBusy(true);
    setError(null);
    const values = {
      title: '',
      body: body.replace(/\s+$/, ''),
      mood,
      diary_date: diaryDate,
      visibility: hidden ? ('private' as const) : ('space' as const),
      // 気分は、本文を非公開にしていてもメンバーに見せる
      share_mood: true,
      content: { ...(doc?.content ?? {}), photos } as Record<string, unknown>,
    };
    try {
      if (doc) {
        await updateDocument(doc.id, values);
        const before = diaryPhotos(doc).flatMap((p) => [p.path, p.thumb ?? '']);
        const now = new Set(photos.flatMap((p) => [p.path, p.thumb ?? '']));
        await removeNotePhotos(before.filter((p) => p && !now.has(p))).catch(() => undefined);
      } else {
        await createDocument(spaceId, 'diary', userId, values);
      }
      router.back();
    } catch (e) {
      setBusy(false);
      if (!doc && isDuplicateDiary(e)) {
        const existing = await findMyDiary(spaceId, userId, diaryDate).catch(() => null);
        if (existing) {
          router.replace({ pathname: '/space/[spaceId]/diary-form', params: { spaceId, docId: existing.id, date: diaryDate } });
          return;
        }
      }
      setError(toMessage(e));
    }
  }

  const weekday = ['日', '月', '火', '水', '木', '金', '土'][new Date(`${diaryDate}T00:00:00`).getDay()];
  const canSave = mood !== null && !busy && !uploading;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <View style={styles.titleRow}>
              <AppText variant="title">{formatDate(diaryDate).replace(/（.*）/, '')}</AppText>
              <AppText variant="label" color="textTertiary">
                {weekday}
              </AppText>
            </View>
          ),
          headerTitleAlign: 'center',
          headerLeft: () => (
            <Pressable accessibilityRole="button" accessibilityLabel="閉じる" onPress={() => router.back()} hitSlop={10}>
              <Icon name="close" size={26} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, hardShadow(theme.shadow)]}>
            <AppText variant="heading" style={styles.center}>
              今日はどんな一日でしたか？
            </AppText>
            <MoodPicker value={mood} onChange={setMood} />
          </View>

          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, hardShadow(theme.shadow)]}>
            <SectionTitle title="日記" />
            <TextInput
              value={body}
              onChangeText={setBody}
              multiline
              maxLength={5000}
              placeholder="日記を書く"
              placeholderTextColor={theme.textTertiary}
              style={[styles.input, type.body, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
            />
            <View style={styles.switchRow}>
              <Icon name="lock-closed-outline" size={18} color="textSecondary" />
              <AppText style={styles.flex}>日記の内容を非公開にする</AppText>
              <Switch
                value={hidden}
                onValueChange={setHidden}
                trackColor={{ true: theme.primary, false: theme.border }}
                accessibilityLabel="日記の内容を非公開にする"
              />
            </View>
            <AppText variant="small" color="textTertiary">
              {hidden ? '気分だけがメンバーに見えます。日記の内容と写真は自分だけが見られます。' : '気分も日記の内容も、メンバーが見られます。'}
            </AppText>
          </View>

          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, hardShadow(theme.shadow)]}>
            <SectionTitle title="写真" />
            <View style={styles.photoRow}>
              {photos.map((photo, i) => {
                const url = urls[photo.thumb ?? photo.path];
                return (
                  <View key={photo.path} style={[styles.photo, { backgroundColor: theme.surfaceMuted }]}>
                    {url && <Image source={{ uri: url }} contentFit="cover" style={StyleSheet.absoluteFill} />}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="写真を外す"
                      onPress={() => setPhotos((current) => current.filter((_, j) => j !== i))}
                      hitSlop={6}
                      style={styles.removePhoto}>
                      <Icon name="close" size={14} color="onPrimary" />
                    </Pressable>
                  </View>
                );
              })}
              {photos.length < MAX_DIARY_PHOTOS && (
                <Pressable
                  accessibilityRole="button"
                  onPress={addPhotos}
                  disabled={uploading}
                  style={[styles.photo, styles.addPhoto, { borderColor: theme.border, opacity: uploading ? 0.5 : 1 }]}>
                  <Icon name="image-outline" size={24} color="textTertiary" />
                  <AppText variant="small" color="textTertiary">
                    {uploading ? '保存中…' : '追加'}
                  </AppText>
                </Pressable>
              )}
            </View>
          </View>
          <ErrorText message={error} />
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderColor: theme.border, paddingBottom: insets.bottom + Spacing.three }]}>
        <Pressable
          accessibilityRole="button"
          onPress={save}
          disabled={!canSave}
          style={({ pressed }) => [
            styles.done,
            { backgroundColor: canSave ? theme.primary : theme.surfaceMuted, opacity: pressed ? 0.8 : 1 },
          ]}>
          <AppText variant="heading" color={canSave ? 'onPrimary' : 'textTertiary'}>
            {busy ? '保存中…' : '完了'}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.one },
  scroll: { flexGrow: 1 },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three },
  card: { borderWidth: 1.5, padding: Spacing.four - 4, gap: Spacing.three },
  input: {
    minHeight: 110,
    borderWidth: 1.5,
    borderRadius: Radius.large,
    padding: Spacing.three,
    textAlignVertical: 'top',
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  photo: { width: 84, height: 84, borderRadius: Radius.medium, overflow: 'hidden' },
  addPhoto: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 2 },
  removePhoto: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three, paddingHorizontal: Spacing.three },
  done: { minHeight: 56, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
});
