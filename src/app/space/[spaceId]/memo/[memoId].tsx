/**
 * 共有メモを書く画面（iPhone のメモの「共有メモ」のように、みんなで同じメモを書ける）
 *   ・上：戻る／参加者・共有・その他／完了
 *   ・書いている間は、キーボードの上に書式のボタン。「Aa」で書式のパネル
 *   ・ほかの人が書いたら「○○さんが編集をしました。」と知らせて、すぐ反映
 *   ・「ハイライトを表示」で、だれがどの行を書いたかを色と名前で表示
 */
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View, type ViewStyle } from 'react-native';
import { FadeInView } from '@/components/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MemoEditor, {
  type MemoCommand,
  type MemoEditorRef,
  type MemoFormatState,
} from '@/components/documents/memo-editor-dom';
import { MemberAvatar, memberTone } from '@/components/member-avatar';
import { memoPhotoPaths, MemoTextColors } from '@/lib/memo-format';
import { AppText, ErrorText, Icon, Loading, type IconName } from '@/components/ui';
import { MaxContentWidth, Radius, softShadow, Spacing } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { deleteDocument, fetchDocument, formatUpdated, updateDocument, type Document } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { usePhotoUrls } from '@/lib/albums';
import { pickNotePhotos } from '@/lib/note-photos';
import { joinMemoPresence, memoHtml, memoLastEditor, saveMemo, subscribeToMemo, type MemoPresence } from '@/lib/memos';
import { useSpace } from '@/lib/space-context';

const SAVE_DELAY = 700;

export default function MemoScreen() {
  const theme = useTheme();
  const fontNames = useFontNames();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();
  const params = useLocalSearchParams<{ memoId: string }>();
  const isNew = params.memoId === 'new';

  const [doc, setDoc] = useState<Document | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [format, setFormat] = useState<MemoFormatState | null>(null);
  const [panel, setPanel] = useState(false);
  const [sheet, setSheet] = useState<'people' | 'more' | null>(null);
  const [highlights, setHighlights] = useState(false);
  const [remote, setRemote] = useState({ html: '', version: 0 });
  const [toast, setToast] = useState<{ by: string; at: string } | null>(null);
  const [present, setPresent] = useState<MemoPresence[]>([]);
  const [saving, setSaving] = useState(false);
  // キーボードの高さ（書式のボタンをキーボードのすぐ上に置くため）
  const [keyboard, setKeyboard] = useState(0);
  // Web 版（Safari・ホーム画面に追加した Web 版）：キーボードが出ると、見えている範囲（visualViewport）が縮む
  const viewport = useVisualViewport();
  // メモに貼った写真の保存場所（表示用の URL を取ってくるため）
  const [photoPaths, setPhotoPaths] = useState<string[]>([]);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const photoUrls = usePhotoUrls(photoPaths);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setKeyboard(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setKeyboard(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  function addPaths(paths: string[]) {
    setPhotoPaths((current) => {
      const next = [...new Set([...current, ...paths])];
      return next.length === current.length ? current : next;
    });
  }

  /** 写真を選んで、カーソルのところに貼る */
  async function addPhotos() {
    setError(null);
    try {
      const result = await pickNotePhotos(spaceId, 4, (done, total) => setUploading({ done, total }));
      setUploading(null);
      if (result.canceled) return;
      addPaths(result.added.map((p) => p.path));
      for (const ref of result.added) editor.current?.exec('image', ref.path);
      if (result.failed) setError(`${result.failed}枚の写真を追加できませんでした。${toMessage(result.firstError)}`);
    } catch (e) {
      setUploading(null);
      setError(toMessage(e));
    }
  }

  const editor = useRef<MemoEditorRef>(null);
  const docRef = useRef<Document | null>(null);
  const pending = useRef<{ html: string; text: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const creating = useRef(false);
  const presence = useRef<ReturnType<typeof joinMemoPresence> | null>(null);

  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  // 読み込み
  useEffect(() => {
    if (isNew) return;
    fetchDocument(params.memoId)
      .then((loaded) => {
        setDoc(loaded);
        if (loaded) addPaths(memoPhotoPaths(memoHtml(loaded)));
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [isNew, params.memoId]);

  const docId = doc?.id ?? null;

  // ほかの人の変更と、いま開いている人
  useEffect(() => {
    if (!docId) return;
    const stop = subscribeToMemo(
      docId,
      (next) => {
        setDoc(next);
        const last = memoLastEditor(next);
        if (last.by !== userId) {
          setRemote((current) => ({ html: memoHtml(next), version: current.version + 1 }));
          addPaths(memoPhotoPaths(memoHtml(next)));
          setToast({ by: last.by, at: last.at ?? next.updated_at });
        }
      },
      () => {
        setError('このメモは削除されました。');
        setDoc(null);
      },
    );
    const joined = joinMemoPresence(docId, userId, (people) => setPresent(people.filter((p) => p.user_id !== userId)));
    presence.current = joined;
    return () => {
      stop();
      joined.leave();
      presence.current = null;
    };
  }, [docId, userId]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // 保存（少し待ってからまとめて）
  async function flush() {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const next = pending.current;
    if (!next) return;
    // 空のメモは保存しない（新しいメモなら作らない）
    if (!next.text.trim()) return;
    const current = docRef.current;
    if (!current && creating.current) return;
    pending.current = null;
    setSaving(true);
    try {
      if (!current) creating.current = true;
      const created = await saveMemo(spaceId, userId, current?.id ?? null, next.html, next.text);
      if (created) {
        setDoc(created);
        docRef.current = created;
        router.setParams({ memoId: created.id });
      }
    } catch (e) {
      setError(toMessage(e));
    } finally {
      creating.current = false;
      setSaving(false);
      // 保存中にさらに書いていたら、続けて保存
      if (pending.current) saveTimer.current = setTimeout(() => void flushRef.current(), SAVE_DELAY);
    }
  }

  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });

  // 画面を閉じるときに、残っている変更を保存
  useEffect(() => () => void flushRef.current(), []);

  async function onChange(html: string, text: string) {
    pending.current = { html, text };
    addPaths(memoPhotoPaths(html));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void flushRef.current(), SAVE_DELAY);
  }

  // 書式のボタンを押した瞬間にもフォーカスが外れるので、少し待ってから「書き終わり」にする
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  async function onFocusChange(value: boolean) {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = null;
    if (value) {
      setFocused(true);
      presence.current?.setEditing(true);
      return;
    }
    blurTimer.current = setTimeout(() => {
      setFocused(false);
      setPanel(false);
      presence.current?.setEditing(false);
    }, 350);
  }

  async function onFormatState(state: MemoFormatState) {
    setFormat(state);
  }

  function run(command: MemoCommand, value?: string) {
    editor.current?.exec(command, value ?? '');
  }

  function done() {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    editor.current?.blur();
    setFocused(false);
    setPanel(false);
    void flush();
  }

  const people = members.map((m) => ({ id: m.user_id, name: memberName(m.user_id), color: memberTone(m.user_id) }));

  if (loading) return <Loading />;
  if (!isNew && !doc && !error) return <Loading />;

  const mine = !doc || doc.created_by === userId;
  const canEdit = mine || doc?.visibility === 'space';
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canDelete = doc !== null && (mine || (isOwner && doc.visibility === 'space'));
  const last = doc ? memoLastEditor(doc) : null;

  async function shareMemo() {
    const text = doc?.body ?? pending.current?.text ?? '';
    if (!text.trim()) return;
    try {
      await Share.share({ message: text });
    } catch {
      // 共有をやめたときは何もしない
    }
  }

  async function removeMemo() {
    if (!doc) return;
    if (!(await confirm('メモを削除', 'このメモを削除しますか？メンバー全員のメモから消えます。', '削除する'))) return;
    try {
      pending.current = null;
      await deleteDocument(doc.id);
      router.back();
    } catch (e) {
      setError(toMessage(e));
    }
  }

  async function updateMeta(values: Partial<Pick<Document, 'pinned' | 'visibility'>>) {
    if (!doc) return;
    setDoc({ ...doc, ...values });
    try {
      await updateDocument(doc.id, values);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: theme.background, paddingTop: insets.top },
        // Web 版では、画面をキーボードの上の見えている範囲にぴったり合わせる（書式のボタンがキーボードのすぐ上に来る）
        viewport && webViewportStyle(viewport),
      ]}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: !focused }} />

      {/* 上のボタン */}
      <View style={styles.topBar}>
        <CircleButton
          icon="chevron-back"
          label="戻る"
          onPress={() => {
            void flush();
            router.back();
          }}
        />
        <View style={styles.flex} />
        <View
          style={[
            styles.pill,
            { backgroundColor: theme.surface, borderColor: theme.border },
            softShadow(theme.shadow),
          ]}>
          <PillButton icon="people-outline" label="参加者" onPress={() => setSheet('people')} badge={present.length} />
          <PillButton icon="share-outline" label="共有" onPress={shareMemo} />
          <PillButton icon="ellipsis-horizontal" label="その他" onPress={() => setSheet('more')} />
        </View>
        {focused && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="完了"
            onPress={done}
            style={[
              styles.doneButton,
              { backgroundColor: theme.primary, borderColor: theme.primary },
              softShadow(theme.shadow),
            ]}>
            <Ionicons name="checkmark" size={28} color={theme.onPrimary} />
          </Pressable>
        )}
      </View>

      {/* いまの状態 */}
      <View style={styles.statusRow}>
        {doc?.visibility === 'private' ? (
          <StatusChip icon="lock-closed-outline" text="自分だけ" />
        ) : (
          <StatusChip icon="people-outline" text={`メンバー ${members.length} 人と共有`} />
        )}
        {present.slice(0, 3).map((p) => (
          <View key={p.user_id} style={styles.presentChip}>
            <MemberAvatar userId={p.user_id} name={memberName(p.user_id)} size={20} />
            <AppText variant="small" color="textSecondary">
              {p.editing ? '編集中' : '表示中'}
            </AppText>
          </View>
        ))}
        <View style={styles.flex} />
        {saving ? (
          <AppText variant="small" color="textTertiary">
            保存中…
          </AppText>
        ) : last?.at ? (
          <AppText variant="small" color="textTertiary">
            {formatUpdated(last.at)}
          </AppText>
        ) : null}
      </View>
      <ErrorText message={error} />

      {/* キーボードが出たら、その高さの分だけ上に詰める（書式のボタンがキーボードのすぐ上に来る） */}
      <View style={[styles.flex, { paddingBottom: keyboard }]}>
        <View
          style={[
            styles.editorWrap,
            { backgroundColor: theme.surface, borderColor: theme.border },
            softShadow(theme.shadow),
            Platform.OS === 'web' && styles.webScroll,
          ]}>
          <MemoEditor
            ref={editor}
            dom={{
              // Expo 標準の WebView は、開いた直後に「DomWebView が見つからない」エラーを出すことがあるため、
              // react-native-webview で動かす
              useExpoDOMWebView: false,
              // iPhone のキーボードの上に出る「∧ ∨ 完了」のバーを出さない（代わりにアプリの書式ボタンを出す）
              hideKeyboardAccessoryView: true,
              keyboardDisplayRequiresUserAction: false,
              style: { flex: 1, backgroundColor: theme.surface },
            }}
            initialHtml={memoHtml(doc)}
            remoteHtml={remote.html}
            remoteVersion={remote.version}
            userId={userId}
            people={people}
            showHighlights={highlights}
            editable={canEdit}
            placeholder="メモを書く"
            colors={{
              text: theme.text,
              muted: theme.textTertiary,
              background: theme.surface,
              primary: theme.primary,
              quote: theme.border,
              check: theme.primary,
            }}
            fonts={{ regular: fontNames.regular, bold: fontNames.bold, display: fontNames.display }}
            photoUrls={photoUrls}
            onChange={onChange}
            onFocusChange={onFocusChange}
            onFormatState={onFormatState}
          />
        </View>

        {/* 書いている間の書式ボタン */}
        {focused && (
          <FadeInView
            style={[
              styles.toolArea,
              { paddingBottom: keyboard > 0 || viewport?.keyboard ? Spacing.two : Spacing.two + insets.bottom },
            ]}>
            {panel && (
              <FadeInView>
                <FormatPanel format={format} run={run} onClose={() => setPanel(false)} />
              </FadeInView>
            )}
            <View
              style={[
                styles.toolbar,
                { backgroundColor: theme.surface, borderColor: theme.border },
                softShadow(theme.shadow),
              ]}>
              <ToolButton
                label="Aa"
                text
                onPress={() => {
                  setPanel((v) => !v);
                  editor.current?.focus();
                }}
                active={panel}
              />
              <ToolButton
                icon="checkmark-circle-outline"
                label="チェックリスト"
                onPress={() => run('check')}
                active={format?.list === 'check'}
              />
              <ToolButton icon="image-outline" label="写真を追加" onPress={addPhotos} />
              <ToolButton
                icon="list"
                label="箇条書き"
                onPress={() => run('bullet')}
                active={format?.list === 'bullet'}
              />
              <ToolButton label="B" text bold onPress={() => run('bold')} active={format?.bold} />
              <ToolButton icon="arrow-back" label="インデントを減らす" onPress={() => run('outdent')} />
              <ToolButton icon="arrow-forward" label="インデントを増やす" onPress={() => run('indent')} />
              <ToolButton
                icon="chatbox-ellipses-outline"
                label="引用"
                onPress={() => run('quote')}
                active={format?.block === 'quote'}
              />
            </View>
          </FadeInView>
        )}
      </View>

      {/* 書いていないとき：下にチェックリスト・写真・新しいメモのボタン（iPhone のメモのように） */}
      {!focused && canEdit && !toast && (
        <FadeInView style={[styles.idleBar, { bottom: insets.bottom + Spacing.three }]}>
          <View
            style={[
              styles.idlePill,
              { backgroundColor: theme.surface, borderColor: theme.border },
              softShadow(theme.shadow),
            ]}>
            <PillButton
              icon="checkmark-circle-outline"
              label="チェックリスト"
              onPress={() => {
                editor.current?.focus();
                run('check');
              }}
            />
            <PillButton icon="image-outline" label="写真を追加" onPress={addPhotos} />
          </View>
          <View style={styles.flex} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="新しいメモ"
            onPress={() => {
              void flush();
              router.replace({ pathname: '/space/[spaceId]/memo/[memoId]', params: { spaceId, memoId: 'new' } });
            }}
            style={[
              styles.circle,
              { backgroundColor: theme.surface, borderColor: theme.border },
              softShadow(theme.shadow),
            ]}>
            <Ionicons name="create-outline" size={24} color={theme.text} />
          </Pressable>
        </FadeInView>
      )}
      {uploading && (
        <View
          style={[
            styles.uploading,
            { top: insets.top + 64, backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <AppText
            variant="small"
            color="primary">{`写真を保存しています… ${uploading.done} / ${uploading.total}`}</AppText>
        </View>
      )}

      {/* 「○○さんが編集をしました。」 */}
      {toast && !focused && (
        <FadeInView
          style={[
            styles.toast,
            { bottom: insets.bottom + Spacing.three, backgroundColor: theme.surface, borderColor: theme.border },
            softShadow(theme.shadow, 2),
          ]}>
          <MemberAvatar userId={toast.by} name={memberName(toast.by)} size={30} />
          <View style={styles.flex}>
            <AppText variant="label">{`${memberName(toast.by)}さんが編集をしました。`}</AppText>
            <AppText variant="small" color="textTertiary">
              {formatUpdated(toast.at)}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="閉じる" hitSlop={8} onPress={() => setToast(null)}>
            <Icon name="close" size={20} />
          </Pressable>
        </FadeInView>
      )}

      {/* 参加者 */}
      <Sheet visible={sheet === 'people'} onClose={() => setSheet(null)}>
        {last && last.by !== userId && (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AppText variant="small" color="textTertiary">
              最新のアップデート
            </AppText>
            <View style={styles.cardRow}>
              <View style={styles.flex}>
                <AppText variant="heading">{`${memberName(last.by)}さんがメモを編集しました。`}</AppText>
                {last.at && (
                  <AppText variant="small" color="textTertiary">
                    {formatUpdated(last.at)}
                  </AppText>
                )}
              </View>
              <MemberAvatar userId={last.by} name={memberName(last.by)} size={32} />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setHighlights(true);
                setSheet(null);
              }}
              style={[styles.updateButton, { backgroundColor: theme.primary }]}>
              <AppText variant="label" color="onPrimary">
                アップデートを表示
              </AppText>
            </Pressable>
          </View>
        )}

        <AppText variant="label" color="textSecondary">
          現在の参加者
        </AppText>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {present.length === 0 ? (
            <AppText color="textTertiary">このメモを編集または閲覧中の共同作業者はいません。</AppText>
          ) : (
            present.map((p) => (
              <View key={p.user_id} style={styles.cardRow}>
                <MemberAvatar userId={p.user_id} name={memberName(p.user_id)} size={30} />
                <AppText style={styles.flex}>{memberName(p.user_id)}</AppText>
                <AppText variant="small" color={p.editing ? 'primary' : 'textTertiary'}>
                  {p.editing ? '編集中' : '表示中'}
                </AppText>
              </View>
            ))
          )}
        </View>

        <View style={[styles.card, styles.cardRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.flex}>
            <AppText variant="heading">ハイライトを表示</AppText>
            <AppText variant="small" color="textTertiary">
              ほかの人が書いた行に、色と名前・時刻を付けます。
            </AppText>
          </View>
          <Switch
            value={highlights}
            onValueChange={setHighlights}
            trackColor={{ true: theme.primary, false: theme.border }}
          />
        </View>

        <AppText variant="label" color="textSecondary">
          {doc?.visibility === 'private' ? '自分だけのメモ' : '共有しているメンバー'}
        </AppText>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {(doc?.visibility === 'private' ? members.filter((m) => m.user_id === userId) : members).map((m) => (
            <View key={m.user_id} style={styles.cardRow}>
              <MemberAvatar userId={m.user_id} name={memberName(m.user_id)} size={30} />
              <AppText style={styles.flex}>
                {memberName(m.user_id)}
                {m.user_id === userId ? '（自分）' : ''}
              </AppText>
              {doc?.created_by === m.user_id && (
                <AppText variant="small" color="textTertiary">
                  作成者
                </AppText>
              )}
            </View>
          ))}
        </View>
      </Sheet>

      {/* その他 */}
      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)}>
        <MenuRow
          icon={doc?.pinned ? 'pin' : 'pin-outline'}
          label={doc?.pinned ? 'ピンを外す' : 'ピンで固定'}
          disabled={!doc}
          onPress={() => {
            void updateMeta({ pinned: !doc?.pinned });
            setSheet(null);
          }}
        />
        {mine && doc && (
          <MenuRow
            icon={doc.visibility === 'private' ? 'people-outline' : 'lock-closed-outline'}
            label={doc.visibility === 'private' ? 'メンバーと共有する' : '自分だけのメモにする'}
            onPress={() => {
              void updateMeta({ visibility: doc.visibility === 'private' ? 'space' : 'private' });
              setSheet(null);
            }}
          />
        )}
        <MenuRow
          icon="color-wand-outline"
          label={highlights ? 'ハイライトを隠す' : 'ハイライトを表示'}
          onPress={() => {
            setHighlights((v) => !v);
            setSheet(null);
          }}
        />
        <MenuRow
          icon="share-outline"
          label="文字を共有・コピー"
          onPress={() => {
            setSheet(null);
            void shareMemo();
          }}
        />
        {canDelete && (
          <MenuRow
            icon="trash-outline"
            label="削除"
            danger
            onPress={() => {
              setSheet(null);
              void removeMemo();
            }}
          />
        )}
      </Sheet>
    </View>
  );
}

// ---------------------------------------------------------------------
// 部品
// ---------------------------------------------------------------------
function CircleButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.circle,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.6 : 1 },
      ]}>
      <Ionicons name={icon} size={24} color={theme.text} />
    </Pressable>
  );
}

function PillButton({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  const theme = useTheme();
  const fonts = useFontNames();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.pillButton, { opacity: pressed ? 0.5 : 1 }]}>
      <Ionicons name={icon} size={23} color={theme.text} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: theme.primary }]}>
          <Text style={[styles.badgeText, { color: theme.onPrimary, fontFamily: fonts.mono }]}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function StatusChip({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.statusChip}>
      <Icon name={icon} size={13} color="textTertiary" />
      <AppText variant="small" color="textTertiary">
        {text}
      </AppText>
    </View>
  );
}

function ToolButton({
  icon,
  label,
  text,
  bold,
  active,
  onPress,
}: {
  icon?: IconName;
  label: string;
  text?: boolean;
  bold?: boolean;
  active?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const fonts = useFontNames();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.toolButton,
        { backgroundColor: active ? theme.primarySoft : 'transparent', opacity: pressed ? 0.5 : 1 },
      ]}>
      {text ? (
        <Text
          style={[
            styles.toolText,
            { color: active ? theme.primary : theme.text, fontFamily: bold ? fonts.bold : fonts.regular },
          ]}>
          {label}
        </Text>
      ) : (
        <Ionicons name={icon!} size={22} color={active ? theme.primary : theme.text} />
      )}
    </Pressable>
  );
}

/** 「Aa」で開く書式のパネル */
function FormatPanel({
  format,
  run,
  onClose,
}: {
  format: MemoFormatState | null;
  run: (c: MemoCommand, v?: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const fonts = useFontNames();
  const [colors, setColors] = useState(false);
  const blocks: { key: MemoCommand; label: string; size: number }[] = [
    { key: 'title', label: 'タイトル', size: 22 },
    { key: 'heading', label: '見出し', size: 18 },
    { key: 'subheading', label: '小見出し', size: 15 },
    { key: 'body', label: '本文', size: 14 },
  ];
  const groupStyle = [styles.group, { backgroundColor: theme.surfaceMuted }];
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: theme.surface, borderColor: theme.border },
        softShadow(theme.shadow, 2),
      ]}>
      <View style={styles.panelHead}>
        <AppText variant="title" style={styles.flex}>
          フォーマット
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="閉じる"
          onPress={onClose}
          style={[styles.panelClose, { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }]}>
          <Ionicons name="close" size={22} color={theme.text} />
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.blockRow, { backgroundColor: theme.surfaceMuted }]}>
        {blocks.map((b) => {
          const active = format?.block === b.key;
          return (
            <Pressable
              key={b.key}
              accessibilityRole="button"
              onPress={() => run(b.key)}
              style={[styles.blockItem, active && { backgroundColor: theme.primary }]}>
              <Text
                style={{ fontFamily: fonts.display, fontSize: b.size, color: active ? theme.onPrimary : theme.text }}>
                {b.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.panelRow}>
        <View style={[groupStyle, styles.flex2]}>
          <GroupButton label="太字" onPress={() => run('bold')} active={format?.bold}>
            <Text style={[styles.fmtText, { color: theme.text, fontFamily: fonts.bold }]}>B</Text>
          </GroupButton>
          <GroupButton label="斜体" onPress={() => run('italic')} active={format?.italic}>
            <Text style={[styles.fmtText, { color: theme.text, fontStyle: 'italic' }]}>I</Text>
          </GroupButton>
          <GroupButton label="下線" onPress={() => run('underline')} active={format?.underline}>
            <Text style={[styles.fmtText, { color: theme.text, textDecorationLine: 'underline' }]}>U</Text>
          </GroupButton>
          <GroupButton label="取り消し線" onPress={() => run('strike')} active={format?.strike}>
            <Text style={[styles.fmtText, { color: theme.text, textDecorationLine: 'line-through' }]}>S</Text>
          </GroupButton>
        </View>
        <View style={[groupStyle, styles.flex1]}>
          <GroupButton label="マーカー" onPress={() => run('highlight')}>
            <Ionicons name="pencil-outline" size={22} color={theme.text} />
          </GroupButton>
          <GroupButton
            label="文字の色"
            onPress={() => {
              setColors((v) => !v);
              run('focus' as MemoCommand);
            }}
            active={colors}>
            <View style={[styles.colorDot, { backgroundColor: MemoTextColors[0] }]} />
          </GroupButton>
        </View>
      </View>

      {colors && (
        <View style={[groupStyle, styles.colorRow]}>
          <GroupButton label="ふつうの色" onPress={() => run('color', 'default')}>
            <View style={[styles.colorDot, { backgroundColor: theme.text }]} />
          </GroupButton>
          {MemoTextColors.map((c) => (
            <GroupButton key={c} label="文字の色" onPress={() => run('color', c)}>
              <View style={[styles.colorDot, { backgroundColor: c }]} />
            </GroupButton>
          ))}
        </View>
      )}

      <View style={styles.panelRow}>
        <View style={[groupStyle, styles.flex2]}>
          <GroupButton label="箇条書き" onPress={() => run('bullet')} active={format?.list === 'bullet'}>
            <Ionicons name="list" size={22} color={theme.text} />
          </GroupButton>
          <GroupButton label="ダッシュのリスト" onPress={() => run('dash')} active={format?.list === 'dash'}>
            <Text style={[styles.fmtText, { color: theme.text }]}>–≡</Text>
          </GroupButton>
          <GroupButton label="番号付きリスト" onPress={() => run('number')} active={format?.list === 'number'}>
            <Text style={[styles.fmtText, { color: theme.text, fontSize: 15 }]}>1.≡</Text>
          </GroupButton>
        </View>
        <View style={[groupStyle, styles.flex1]}>
          <GroupButton label="インデントを減らす" onPress={() => run('outdent')}>
            <Ionicons name="arrow-back" size={20} color={theme.text} />
          </GroupButton>
          <GroupButton label="インデントを増やす" onPress={() => run('indent')}>
            <Ionicons name="arrow-forward" size={20} color={theme.text} />
          </GroupButton>
        </View>
        <View style={[groupStyle, styles.flexHalf]}>
          <GroupButton label="引用" onPress={() => run('quote')} active={format?.block === 'quote'}>
            <Ionicons name="chatbox-ellipses-outline" size={20} color={theme.text} />
          </GroupButton>
        </View>
      </View>
    </View>
  );
}

function GroupButton({
  label,
  onPress,
  active,
  children,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.groupButton,
        { backgroundColor: active ? theme.primarySoft : 'transparent', opacity: pressed ? 0.5 : 1 },
      ]}>
      {children}
    </Pressable>
  );
}

function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="閉じる" style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheetWrap, { paddingTop: insets.top + 64 }]} pointerEvents="box-none">
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.background, borderColor: theme.border },
            softShadow(theme.shadow, 2),
          ]}>
          <ScrollView contentContainerStyle={styles.sheetContent}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function MenuRow({
  icon,
  label,
  onPress,
  danger,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.menuRow,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 },
      ]}>
      <AppText color={danger ? 'danger' : 'text'} style={styles.flex}>
        {label}
      </AppText>
      <Ionicons name={icon} size={20} color={danger ? theme.danger : theme.text} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Web 版でキーボードの上に合わせる
// ---------------------------------------------------------------------
type Viewport = { top: number; height: number; keyboard: boolean };

/** Web で、キーボードを除いた「見えている範囲」を返す（スマホのアプリでは null） */
function useVisualViewport(): Viewport | null {
  const [viewport, setViewport] = useState<Viewport | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      const keyboard = window.innerHeight - vv.height > 80;
      setViewport({ top: vv.offsetTop, height: vv.height, keyboard });
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return viewport;
}

function webViewportStyle(v: Viewport): ViewStyle {
  if (!v.keyboard) return {};
  // Safari はキーボードが出ると画面全体を上にずらすので、見えている範囲に固定する
  return { position: 'fixed' as 'absolute', top: v.top, left: 0, right: 0, height: v.height };
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  flex1: { flex: 1 },
  flex2: { flex: 2 },
  flexHalf: { flex: 0.6 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  circle: {
    borderRadius: Radius.round,
    width: 46,
    height: 46,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    height: 46,
  },
  pillButton: { paddingHorizontal: Spacing.three - 2, height: 46, alignItems: 'center', justifyContent: 'center' },
  badge: {
    borderRadius: Radius.round,
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { fontSize: 10 },
  doneButton: {
    borderRadius: Radius.round,
    width: 46,
    height: 46,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.one,
    flexWrap: 'wrap',
  },
  statusChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  presentChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editorWrap: {
    flex: 1,
    width: 'auto',
    maxWidth: MaxContentWidth + 80,
    alignSelf: 'stretch',
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  webScroll: { overflow: 'scroll' as 'scroll' },
  toolArea: { paddingHorizontal: Spacing.two, gap: Spacing.two },
  idleBar: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
  },
  idlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    height: 50,
  },
  uploading: {
    position: 'absolute',
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    height: 50,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  toolButton: {
    minWidth: 40,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  toolText: { fontSize: 18 },
  panel: {
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  panelHead: { flexDirection: 'row', alignItems: 'center' },
  panelClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  blockRow: { borderRadius: Radius.pill, padding: 4, gap: 2, alignItems: 'center' },
  blockItem: { paddingHorizontal: Spacing.three, height: 44, borderRadius: Radius.pill, justifyContent: 'center' },
  panelRow: { flexDirection: 'row', gap: Spacing.two },
  group: { flexDirection: 'row', borderRadius: Radius.pill, overflow: 'hidden', height: 50 },
  groupButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fmtText: { fontSize: 20 },
  colorRow: { height: 46 },
  colorDot: { width: 22, height: 22 },
  toast: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheetWrap: { flex: 1, alignItems: 'center', paddingHorizontal: Spacing.three },
  sheet: { borderRadius: Radius.large, width: '100%', maxWidth: 420, maxHeight: '80%', borderWidth: 1.5 },
  sheetContent: { padding: Spacing.three, gap: Spacing.three },
  card: { borderWidth: 1, borderRadius: Radius.large, padding: Spacing.three, gap: Spacing.two + 2 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  updateButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
});
