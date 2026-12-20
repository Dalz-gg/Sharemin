import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MemberAvatar } from '@/components/member-avatar';
import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { ON_SCRIM, SCRIM, StoredImage } from '@/components/photo-grid';
import {
  AppText,
  Button,
  Chip,
  EmptyState,
  ErrorText,
  Icon,
  IconButton,
  Loading,
  SectionTitle,
  TextField,
} from '@/components/ui';
import { MaxContentWidth, Spacing, Radius } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import {
  addComment,
  deleteComment,
  deletePhoto,
  fetchAlbum,
  fetchComments,
  fetchLikes,
  fetchPhoto,
  fetchPhotos,
  formatCommentTime,
  formatDotDate,
  setLiked,
  subscribeToSpaceAlbums,
  updateAlbum,
  updateCaption,
  usePhotoUrls,
  type Album,
  type Photo,
  type PhotoComment,
  type PhotoLike,
} from '@/lib/albums';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

/** 写真を大きく見る画面（いいね・コメント・説明文・表紙にする・削除） */
export default function PhotoScreen() {
  const { photoId } = useLocalSearchParams<{ photoId: string }>();
  const theme = useTheme();
  const type = useTypography();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();

  const [photo, setPhoto] = useState<Photo | null>(null);
  const [album, setAlbum] = useState<Album | null>(null);
  const [siblings, setSiblings] = useState<Photo[]>([]);
  const [comments, setComments] = useState<PhotoComment[]>([]);
  const [likes, setLikes] = useState<PhotoLike[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [editingCaption, setEditingCaption] = useState(false);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState<'caption' | 'cover' | 'delete' | null>(null);

  const load = useCallback(async () => {
    try {
      const loaded = await fetchPhoto(photoId);
      const [loadedAlbum, loadedSiblings, loadedComments, loadedLikes] = await Promise.all([
        fetchAlbum(loaded.album_id),
        fetchPhotos(loaded.album_id),
        fetchComments(photoId),
        fetchLikes([photoId]),
      ]);
      setPhoto(loaded);
      setAlbum(loadedAlbum);
      setSiblings(loadedSiblings);
      setComments(loadedComments);
      setLikes(loadedLikes);
      setError(null);
    } catch (e) {
      setError(toMessage(e));
      setPhoto(null);
    } finally {
      setLoading(false);
    }
  }, [photoId]);

  // 画面を開いたとき・前後の写真に移ったときに読み込む
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => subscribeToSpaceAlbums(spaceId, load), [spaceId, load]);

  const urls = usePhotoUrls([photo?.storage_path]);
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const isUploader = photo?.uploaded_by === userId;
  const canManageAlbum = album !== null && (album.created_by === userId || isOwner);
  const canDelete = isUploader || canManageAlbum;
  const liked = likes.some((l) => l.user_id === userId);

  // 前後の写真（アルバムの並び順）
  const index = siblings.findIndex((p) => p.id === photoId);
  const previous = index > 0 ? siblings[index - 1] : null;
  const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;
  const go = (target: Photo) => {
    setEditingCaption(false);
    router.setParams({ photoId: target.id });
  };

  // 写真の表示サイズ（画面の幅に合わせ、縦長すぎる写真は高さを抑える）
  const contentWidth = Math.min(window.width, MaxContentWidth);
  const imageHeight = useMemo(() => {
    const ratio = photo?.width && photo?.height ? photo.height / photo.width : 0.75;
    return Math.min(contentWidth * ratio, window.height * 0.62);
  }, [photo, contentWidth, window.height]);

  async function toggleLike() {
    if (!photo) return;
    const nextLiked = !liked;
    // 先に画面を変える（失敗したら戻す）
    setLikes((current) =>
      nextLiked
        ? [...current, { photo_id: photo.id, user_id: userId, created_at: new Date().toISOString() }]
        : current.filter((l) => l.user_id !== userId),
    );
    try {
      await setLiked(photo.id, userId, nextLiked);
    } catch (e) {
      setError(toMessage(e));
      setLikes(await fetchLikes([photo.id]).catch(() => likes));
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || !photo || sending) return;
    setSending(true);
    try {
      await addComment(photo.id, body);
      setDraft('');
      setComments(await fetchComments(photo.id));
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function removeComment(comment: PhotoComment) {
    const ok = await confirm('コメントを削除', `「${comment.body}」を削除しますか？`, '削除する');
    if (!ok) return;
    try {
      await deleteComment(comment.id);
      setComments((current) => current.filter((c) => c.id !== comment.id));
    } catch (e) {
      setError(toMessage(e));
    }
  }

  async function saveCaption() {
    if (!photo) return;
    setBusy('caption');
    try {
      await updateCaption(photo.id, caption);
      setPhoto({ ...photo, caption: caption.trim() });
      setEditingCaption(false);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function makeCover() {
    if (!photo || !album) return;
    setBusy('cover');
    try {
      await updateAlbum(album.id, { cover_photo_id: photo.id });
      setAlbum({ ...album, cover_photo_id: photo.id });
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!photo) return;
    const ok = await confirm('写真を削除', 'この写真と、ついているコメント・いいねを削除します。元に戻せません。', '削除する');
    if (!ok) return;
    setBusy('delete');
    try {
      await deletePhoto(photo);
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  if (loading) return <Loading />;
  if (!photo) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.background, padding: Spacing.three }]}>
        <ErrorText message={error} />
        <EmptyState icon="image-outline" title="写真が見つかりません" message="削除された可能性があります。" />
      </View>
    );
  }

  const likers = likes.map((l) => (l.user_id === userId ? '自分' : memberName(l.user_id)));
  const shotDate = photo.taken_at ?? photo.created_at;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      <Stack.Screen
        options={{
          title: index >= 0 ? `${String(index + 1).padStart(2, '0')} / ${String(siblings.length).padStart(2, '0')}` : '',
          headerRight: canDelete
            ? () => <IconButton name="trash-outline" label="写真を削除" color="danger" onPress={remove} />
            : undefined,
        }}
      />

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={[styles.stage, { height: imageHeight, backgroundColor: theme.surfaceMuted, borderBottomColor: theme.border }]}>
          <StoredImage
            path={photo.storage_path}
            url={urls[photo.storage_path]}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            label={photo.caption}
          />
          {previous && <NavButton side="left" onPress={() => go(previous)} />}
          {next && <NavButton side="right" onPress={() => go(next)} />}
        </View>

        <View style={styles.inner}>
          <View style={styles.byline}>
            <MemberAvatar userId={photo.uploaded_by} name={memberName(photo.uploaded_by)} size={36} />
            <View style={styles.flex}>
              <AppText variant="heading">{memberName(photo.uploaded_by)}</AppText>
              <View style={styles.bylineMeta}>
                <AppText variant="meta" color="primary">
                  {photo.taken_at ? 'SHOT' : 'ADDED'}
                </AppText>
                <AppText variant="meta" color="textSecondary">
                  {formatDotDate(shotDate)}
                </AppText>
                {album && (
                  <AppText variant="small" color="textSecondary" numberOfLines={1} style={styles.flex}>
                    {album.title}
                  </AppText>
                )}
              </View>
            </View>
          </View>

          {editingCaption ? (
            <View style={styles.captionEdit}>
              <TextField
                label="説明"
                value={caption}
                onChangeText={setCaption}
                placeholder="例：みんなで行った伏見稲荷"
                maxLength={200}
                multiline
                autoFocus
              />
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button title="やめる" variant="ghost" onPress={() => setEditingCaption(false)} compact />
                </View>
                <View style={styles.flex}>
                  <Button title="保存する" onPress={saveCaption} loading={busy === 'caption'} compact />
                </View>
              </View>
            </View>
          ) : photo.caption ? (
            <Pressable
              disabled={!isUploader}
              onPress={() => {
                setCaption(photo.caption);
                setEditingCaption(true);
              }}>
              <AppText>{photo.caption}</AppText>
            </Pressable>
          ) : isUploader ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setCaption('');
                setEditingCaption(true);
              }}
              style={styles.addCaption}>
              <Icon name="create-outline" size={16} color="textSecondary" />
              <AppText color="textSecondary">説明を書く</AppText>
            </Pressable>
          ) : null}

          <View style={styles.row}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={liked ? 'いいねを取り消す' : 'いいね'}
              accessibilityState={{ selected: liked }}
              onPress={toggleLike}
              scaleTo={0.92}
              style={[
                styles.likeButton,
                {
                  backgroundColor: liked ? theme.primarySoft : theme.surface,
                  borderColor: liked ? theme.primary : theme.border,
                },
              ]}>
              {/* いいねしたら、ハートがすっと出る（key を変えて動きをやり直す） */}
              {liked ? (
                <PopIn key="liked">
                  <Icon name="heart" size={20} color="primary" />
                </PopIn>
              ) : (
                <Icon name="heart-outline" size={20} color="textSecondary" />
              )}
              <AppText variant="label" color={liked ? 'primary' : 'text'}>
                いいね
              </AppText>
              {likes.length > 0 && (
                <AppText variant="meta" color={liked ? 'primary' : 'textSecondary'}>
                  {likes.length}
                </AppText>
              )}
            </PressableScale>
            {canManageAlbum && album?.cover_photo_id !== photo.id && (
              <Button
                title="表紙にする"
                icon="bookmark-outline"
                variant="ghost"
                compact
                onPress={makeCover}
                loading={busy === 'cover'}
              />
            )}
            {album?.cover_photo_id === photo.id && <Chip icon="bookmark" label="表紙" selected />}
          </View>
          {likers.length > 0 && (
            <AppText variant="small" color="textSecondary">
              {likers.join('、')} がいいねしました
            </AppText>
          )}

          <ErrorText message={error} />

          <SectionTitle icon="chatbubble-outline" title={`コメント ${comments.length}`} />
          {comments.length === 0 && (
            <AppText color="textTertiary">最初のコメントを書いてみましょう。</AppText>
          )}
          {comments.map((comment, i) => {
            const mine = comment.user_id === userId;
            return (
              <FadeInView key={comment.id} index={i} style={styles.comment}>
                <MemberAvatar userId={comment.user_id} name={memberName(comment.user_id)} size={32} />
                <View style={[styles.commentBody, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.commentHead}>
                    <AppText variant="label">{mine ? '自分' : memberName(comment.user_id)}</AppText>
                    <AppText variant="meta" color="textTertiary">
                      {formatCommentTime(comment.created_at)}
                    </AppText>
                    {(mine || isOwner) && (
                      <View style={styles.commentDelete}>
                        <IconButton
                          name="close"
                          label="コメントを削除"
                          size={16}
                          color="textTertiary"
                          onPress={() => removeComment(comment)}
                        />
                      </View>
                    )}
                  </View>
                  <AppText>{comment.body}</AppText>
                </View>
              </FadeInView>
            );
          })}
        </View>
      </ScrollView>

      <View
        style={[
          styles.composer,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.two) + Spacing.one,
          },
        ]}>
        <View style={styles.composerInner}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="コメントを書く…"
            placeholderTextColor={theme.textTertiary}
            onSubmitEditing={send}
            submitBehavior="submit"
            returnKeyType="send"
            maxLength={500}
            style={[
              styles.composerInput,
              type.body,
              { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="コメントを送る"
            onPress={send}
            disabled={!draft.trim() || sending}
            scaleTo={0.9}
            style={[
              styles.sendButton,
              { backgroundColor: theme.primary, borderColor: theme.primary, opacity: !draft.trim() || sending ? 0.4 : 1 },
            ]}>
            <Icon name="arrow-up" size={20} color="onPrimary" />
          </PressableScale>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function NavButton({ side, onPress }: { side: 'left' | 'right'; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={side === 'left' ? '前の写真' : '次の写真'}
      onPress={onPress}
      hitSlop={8}
      scaleTo={0.88}
      style={[styles.nav, side === 'left' ? styles.navLeft : styles.navRight]}>
      <Ionicons name={side === 'left' ? 'chevron-back' : 'chevron-forward'} size={22} color={ON_SCRIM} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: Spacing.four },
  stage: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', borderBottomWidth: 1 },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  byline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  bylineMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  captionEdit: { gap: Spacing.two },
  addCaption: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  likeButton: {
    borderRadius: Radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    height: 40,
    borderWidth: 1,
  },
  comment: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  commentBody: {
    borderRadius: Radius.bubble,
    flex: 1,
    gap: Spacing.half,
    padding: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderWidth: 1,
  },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  commentDelete: { marginLeft: 'auto' },
  nav: {
    borderRadius: Radius.round,
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SCRIM,
  },
  navLeft: { left: Spacing.two },
  navRight: { right: Spacing.two },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, paddingHorizontal: Spacing.three },
  composerInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  composerInput: {
    borderRadius: Radius.pill,
    flex: 1,
    outlineStyle: 'solid',
    outlineWidth: 0,
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
  },
  sendButton: { borderRadius: Radius.round, width: 44, height: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
