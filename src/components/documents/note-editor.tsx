/**
 * 思い出アルバムノートを作る・編集する
 * 上にページの一覧、真ん中に今のページ、下に「配置・写真・背景・テンプレ・シール・文字」の道具を並べます。
 */
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { AlbumPhotoPicker } from '@/components/documents/album-photo-picker';
import { NotePageView } from '@/components/documents/note-page';
import { ShapeSticker } from '@/components/documents/note-shapes';
import { AppText, Button, Chip, ErrorText, Icon, SegmentedControl, TextField, type IconName } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { usePhotoUrls, type Photo } from '@/lib/albums';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { createDocument, deleteDocument, fetchDocument, updateDocument, type Document } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import type { Visibility } from '@/lib/lists';
import {
  BackgroundOrder,
  Backgrounds,
  blankPage,
  DecoTemplates,
  FrameOrder,
  Frames,
  IconStickerGroups,
  ITEM_TEXT_MAX,
  InkOrder,
  Inks,
  layoutsFor,
  MAX_ITEMS_PER_PAGE,
  MAX_PAGES,
  MAX_PHOTOS_PER_PAGE,
  newId,
  newItem,
  PAGE_RATIO,
  PAGE_TEXT_MAX,
  pagePhotoPaths,
  PageTextSizes,
  PaperOrder,
  Papers,
  readNoteContent,
  ShapeOrder,
  Shapes,
  textPage,
  TextStyleOrder,
  TextStyles,
  toNoteContent,
  withLayout,
  withTemplate,
  findLayout,
  type DecoItem,
  type InkKey,
  type NotePage,
  type PhotoLayout,
  type PhotoRef,
  type TextSize,
  type TextStyleKey,
} from '@/lib/note-design';
import { mergeNotePages } from '@/lib/note-merge';
import { albumPhotoRef, pickNotePhotos, removeNotePhotos } from '@/lib/note-photos';
import { useSpace } from '@/lib/space-context';

type Tab = 'layout' | 'photo' | 'background' | 'template' | 'sticker' | 'text';

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'template', label: 'テンプレ', icon: 'color-palette-outline' },
  { key: 'layout', label: '配置', icon: 'grid-outline' },
  { key: 'photo', label: '写真', icon: 'images-outline' },
  { key: 'background', label: '背景', icon: 'layers-outline' },
  { key: 'sticker', label: 'シール', icon: 'star-outline' },
  { key: 'text', label: '文字', icon: 'text-outline' },
];

type PickTarget = { kind: 'cells' } | { kind: 'background' };

/** 新しいノートの最初のページ */
function firstPages(doc: Document | null): NotePage[] {
  if (!doc) return [withTemplate(blankPage(), DecoTemplates.find((t) => t.key === 'natural')!)];
  const pages = readNoteContent(doc.content);
  if (pages.length) return pages;
  // 前からあるノート（文字だけ）は、文字のページにする
  return [textPage(doc.body)];
}

export function NoteEditor({
  doc,
  canDelete,
  isAuthor = true,
  others = [],
  remoteSavedBy = null,
  onSaved,
  onCancel,
}: {
  doc: Document | null;
  canDelete: boolean;
  /** 作った人か（公開範囲を変えられるのは作った人だけ） */
  isAuthor?: boolean;
  /** いっしょに編集している人の名前 */
  others?: string[];
  /** 編集中に、ほかの人が保存したとき、その人の名前 */
  remoteSavedBy?: string | null;
  /** 保存できたとき（読む画面に戻る） */
  onSaved: (saved: Document | null) => void;
  /** 保存せずに読む画面へ戻る */
  onCancel?: () => void;
}) {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId } = useSpace();

  const [title, setTitle] = useState(doc?.title ?? '');
  const [pages, setPages] = useState<NotePage[]>(() => firstPages(doc));
  const [index, setIndex] = useState(0);
  const [tab, setTab] = useState<Tab>('template');
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [textSelected, setTextSelected] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>(doc?.visibility ?? 'space');
  const [ink, setInk] = useState<InkKey>('coral');
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [picker, setPicker] = useState<PickTarget | null>(null);
  const [width, setWidth] = useState(0);
  // シールを動かしている間は、画面をスクロールさせない
  const [dragging, setDragging] = useState(false);
  const [dirty, setDirty] = useState(false);

  const pageIndex = Math.min(index, pages.length - 1);
  const page = pages[pageIndex];
  const layout = findLayout(page.layout);
  const item = page.items.find((i) => i.id === selectedItem) ?? null;

  const allPaths = useMemo(() => pages.flatMap((p) => [...pagePhotoPaths(p), ...pagePhotoPaths(p, true)]), [pages]);
  const urls = usePhotoUrls(allPaths);

  // --- ページを書き換える小さな関数 ---
  function updatePage(update: (current: NotePage) => NotePage) {
    setDirty(true);
    setPages((current) => current.map((p, i) => (i === pageIndex ? update(p) : p)));
  }

  function updateItem(id: string, update: (current: DecoItem) => DecoItem) {
    updatePage((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? update(i) : i)) }));
  }

  function clearSelection() {
    setSelectedItem(null);
    setSelectedCell(null);
    setTextSelected(false);
  }

  function goTo(next: number) {
    clearSelection();
    setIndex(Math.max(0, Math.min(pages.length - 1, next)));
  }

  function addItem(seed: Omit<DecoItem, 'id' | 'x' | 'y'>) {
    if (page.items.length >= MAX_ITEMS_PER_PAGE) {
      setError(`1 ページに置ける飾りは ${MAX_ITEMS_PER_PAGE} 個までです。`);
      return;
    }
    const created = newItem(seed, page.items.length);
    updatePage((p) => ({ ...p, items: [...p.items, created] }));
    setSelectedCell(null);
    setTextSelected(false);
    setSelectedItem(created.id);
  }

  // --- 写真を入れる ---
  /** 入れる先の枠（選んだ枠 → 空いている枠の順） */
  function targetCells(): number[] {
    const count = layout?.count ?? 0;
    const empty = Array.from({ length: count }, (_, i) => i).filter((i) => !page.photos[i]);
    if (selectedCell !== null) return [selectedCell, ...empty.filter((i) => i !== selectedCell)];
    return empty.length ? empty : Array.from({ length: count }, (_, i) => i);
  }

  function placePhotos(refs: PhotoRef[]) {
    const targets = targetCells();
    updatePage((p) => {
      const photos = [...p.photos];
      refs.forEach((ref, i) => {
        if (i < targets.length) photos[targets[i]] = ref;
      });
      return { ...p, photos };
    });
  }

  async function pickFromDevice(target: PickTarget) {
    setError(null);
    const limit = target.kind === 'background' ? 1 : selectedCell !== null ? 1 : Math.max(1, targetCells().length);
    if (target.kind === 'cells' && (layout?.count ?? 0) === 0) {
      setError('このページには写真の枠がありません。「配置」で写真の枚数を選んでください。');
      return;
    }
    try {
      const result = await pickNotePhotos(spaceId, limit, (done, total) => setProgress({ done, total }));
      setProgress(null);
      if (result.canceled) return;
      if (target.kind === 'background') {
        if (result.added[0]) updatePage((p) => ({ ...p, bg: { ...p.bg, kind: 'photo', photo: result.added[0] } }));
      } else {
        placePhotos(result.added);
      }
      if (result.failed) setError(`${result.failed}枚の写真を追加できませんでした。${toMessage(result.firstError)}`);
    } catch (e) {
      setProgress(null);
      setError(toMessage(e));
    }
  }

  function pickFromAlbum(photos: Photo[]) {
    const refs = photos.map(albumPhotoRef);
    if (picker?.kind === 'background') {
      if (refs[0]) updatePage((p) => ({ ...p, bg: { ...p.bg, kind: 'photo', photo: refs[0] } }));
    } else {
      placePhotos(refs);
    }
  }

  // --- ページの追加・並べ替え・削除 ---
  function addPage() {
    if (pages.length >= MAX_PAGES) return setError(`ページは ${MAX_PAGES} ページまでです。`);
    // 今のページのデザイン（背景・ふち・テンプレの飾り）を引き継いだ新しいページ
    const next: NotePage = {
      ...blankPage(),
      bg: page.bg.kind === 'photo' ? { kind: 'plain', paper: page.bg.paper } : { ...page.bg },
      frame: page.frame,
      textColor: page.textColor,
      template: page.template,
      items: page.items.filter((i) => i.t).map((i) => ({ ...i, id: newId() })),
    };
    setDirty(true);
    setPages((current) => [...current.slice(0, pageIndex + 1), next, ...current.slice(pageIndex + 1)]);
    clearSelection();
    setIndex(pageIndex + 1);
  }

  function duplicatePage() {
    if (pages.length >= MAX_PAGES) return setError(`ページは ${MAX_PAGES} ページまでです。`);
    const copy: NotePage = { ...page, id: newId(), items: page.items.map((i) => ({ ...i, id: newId() })) };
    setDirty(true);
    setPages((current) => [...current.slice(0, pageIndex + 1), copy, ...current.slice(pageIndex + 1)]);
    clearSelection();
    setIndex(pageIndex + 1);
  }

  function movePage(delta: number) {
    const to = pageIndex + delta;
    if (to < 0 || to >= pages.length) return;
    setDirty(true);
    setPages((current) => {
      const next = [...current];
      [next[pageIndex], next[to]] = [next[to], next[pageIndex]];
      return next;
    });
    setIndex(to);
  }

  async function removePage() {
    if (pages.length <= 1) return setError('ノートには 1 ページ以上が必要です。');
    if (!(await confirm('ページを削除', `${pageIndex + 1} ページ目を削除しますか？`, '削除する'))) return;
    setDirty(true);
    setPages((current) => current.filter((_, i) => i !== pageIndex));
    clearSelection();
    setIndex(Math.max(0, pageIndex - 1));
  }

  // --- 保存・削除 ---
  async function save() {
    setError(null);
    if (!title.trim()) return setError('ノートのタイトルを入力してください。');
    setBusy('save');
    try {
      let created: Document | null = null;
      let finalPages = pages;
      let finalTitle = title.trim();
      let latest: Document | null = null;
      if (doc) {
        // 共同編集：編集を始めてから、ほかの人が保存していたら、変更をまとめてから保存する
        latest = await fetchDocument(doc.id);
        if (!latest) throw new Error('見つかりません。ノートが削除された可能性があります。');
        if (latest.updated_at !== doc.updated_at) {
          finalPages = mergeNotePages(firstPages(doc), pages, firstPages(latest));
          if (finalTitle === doc.title) finalTitle = latest.title;
          setPages(finalPages);
        }
      }
      const body = finalPages
        .map((p) => p.text.trim())
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 20000);
      const values = {
        title: finalTitle,
        body,
        ...(isAuthor ? { visibility } : {}),
        content: {
          ...toNoteContent(finalPages),
          last_by: userId,
          last_at: new Date().toISOString(),
        } as unknown as Record<string, unknown>,
      };
      if (doc) await updateDocument(doc.id, values);
      else created = await createDocument(spaceId, 'note', userId, { ...values, visibility });
      // 使わなくなった写真ファイルを片付ける（ノート用に上げたものだけ。消せるのは自分が上げたものだけ）
      if (doc) {
        const paths = (d: Document) =>
          readNoteContent(d.content).flatMap((p) => [...pagePhotoPaths(p), ...pagePhotoPaths(p, true)]);
        const before = new Set([...paths(doc), ...(latest ? paths(latest) : [])]);
        const now = new Set(finalPages.flatMap((p) => [...pagePhotoPaths(p), ...pagePhotoPaths(p, true)]));
        await removeNotePhotos([...before].filter((p) => !now.has(p))).catch(() => undefined);
      }
      setBusy(null);
      setDirty(false);
      if (created) {
        // 新しいノートは、できあがったノートを読む画面に切り替える
        router.replace({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: created.id } });
      } else {
        // 保存した内容をサーバーから読み直す（次に編集するときの基準を正しくするため）
        const fresh = doc ? await fetchDocument(doc.id).catch(() => null) : null;
        onSaved(fresh ?? (doc ? { ...doc, ...values, updated_at: new Date().toISOString() } : null));
      }
    } catch (e) {
      setBusy(null);
      setError(toMessage(e));
    }
  }

  async function remove() {
    if (!doc) return;
    if (!(await confirm('ノートを削除', 'このノートを削除しますか？元に戻せません。', '削除する'))) return;
    setBusy('delete');
    try {
      await deleteDocument(doc.id);
      await removeNotePhotos(allPaths).catch(() => undefined);
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function cancel() {
    if (dirty && !(await confirm('編集をやめる', '保存していない変更は消えます。よろしいですか？', 'やめる'))) return;
    onCancel?.();
  }

  const pageWidth = width;

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: doc ? 'ノートを編集' : '新しいノート',
          // 編集中は、右へのスワイプで前の画面に戻らないようにする（シールを動かすときの誤操作を防ぐ）
          gestureEnabled: false,
          fullScreenGestureEnabled: false,
          headerRight: () => (
            <Pressable accessibilityRole="button" onPress={save} disabled={busy !== null} hitSlop={8} style={styles.headerSave}>
              <AppText variant="label" color="primary">
                保存
              </AppText>
            </Pressable>
          ),
        }}
      />

      <ScrollView
        scrollEnabled={!dragging}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}>
      <View style={styles.inner}>
      {(others.length > 0 || remoteSavedBy) && (
        <View style={[styles.coBanner, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <Icon name="people-outline" size={16} color="primary" />
          <AppText variant="small" color="textSecondary" style={styles.flex}>
            {[
              others.length > 0 ? `${others.join('、')} さんも編集中です。` : '',
              remoteSavedBy ? `${remoteSavedBy} さんが保存しました。` : '',
              '保存すると、ほかの人の変更とまとめて保存します。',
            ].join('')}
          </AppText>
        </View>
      )}
      <TextField label="タイトル" value={title} onChangeText={(v) => { setTitle(v); setDirty(true); }} placeholder="例：夏の京都旅行" maxLength={60} />

      {/* ページの一覧 */}
      <View style={styles.pagesRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pageStrip}>
          {pages.map((p, i) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`${i + 1} ページ目`}
              onPress={() => goTo(i)}
              style={[styles.thumb, { borderColor: i === pageIndex ? theme.primary : 'transparent' }]}>
              <NotePageView page={p} width={48} urls={urls} thumbs />
              <AppText variant="small" color={i === pageIndex ? 'primary' : 'textTertiary'} style={styles.center}>
                {i + 1}
              </AppText>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ページを追加"
            onPress={addPage}
            style={[styles.addPage, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <Icon name="add" size={22} color="primary" />
            <AppText variant="small" color="primary">
              追加
            </AppText>
          </Pressable>
        </ScrollView>
      </View>

      <View style={styles.pageTools}>
        <AppText variant="label" color="textSecondary" style={styles.flex}>
          {pageIndex + 1} / {pages.length} ページ
        </AppText>
        <SmallButton icon="chevron-back" label="前へ移動" onPress={() => movePage(-1)} disabled={pageIndex === 0} />
        <SmallButton icon="chevron-forward" label="後ろへ移動" onPress={() => movePage(1)} disabled={pageIndex === pages.length - 1} />
        <SmallButton icon="copy-outline" label="ページを複製" onPress={duplicatePage} />
        <SmallButton icon="trash-outline" label="ページを削除" onPress={removePage} disabled={pages.length <= 1} />
      </View>

      {/* 今のページ */}
      <View style={styles.pageWrap} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
        {pageWidth > 0 && (
          <NotePageView
            page={page}
            width={pageWidth}
            urls={urls}
            editor={{
              selectedItem,
              selectedCell,
              textSelected,
              selectColor: theme.primary,
              onSelectItem: (id) => {
                setSelectedItem(id);
                setSelectedCell(null);
                setTextSelected(false);
              },
              onMoveItem: (id, x, y) => updateItem(id, (i) => ({ ...i, x, y })),
              onPressCell: (cell) => {
                setSelectedItem(null);
                setTextSelected(false);
                setSelectedCell((current) => (current === cell ? null : cell));
              },
              onDragState: setDragging,
              onPressText: () => {
                setSelectedItem(null);
                setSelectedCell(null);
                setTextSelected(true);
              },
            }}
          />
        )}
      </View>
      {progress && (
        <AppText variant="small" color="primary">
          写真を保存しています… {progress.done} / {progress.total}
        </AppText>
      )}
      <ErrorText message={error} />

      {/* 選んでいるものの道具 */}
      {item ? (
        <ItemTools
          item={item}
          onChange={(update) => updateItem(item.id, update)}
          onFront={() =>
            updatePage((p) => ({ ...p, items: [...p.items.filter((i) => i.id !== item.id), item] }))
          }
          onDuplicate={() => {
            if (page.items.length >= MAX_ITEMS_PER_PAGE) return;
            const copy: DecoItem = { ...item, id: newId(), x: item.x + 0.04, y: item.y + 0.04, t: undefined };
            updatePage((p) => ({ ...p, items: [...p.items, copy] }));
            setSelectedItem(copy.id);
          }}
          onDelete={() => {
            updatePage((p) => ({ ...p, items: p.items.filter((i) => i.id !== item.id) }));
            setSelectedItem(null);
          }}
          onClose={clearSelection}
        />
      ) : selectedCell !== null ? (
        <CellTools
          index={selectedCell}
          count={layout?.count ?? 0}
          hasPhoto={Boolean(page.photos[selectedCell])}
          onDevice={() => pickFromDevice({ kind: 'cells' })}
          onAlbum={() => setPicker({ kind: 'cells' })}
          onClear={() => updatePage((p) => ({ ...p, photos: p.photos.map((ph, i) => (i === selectedCell ? null : ph)) }))}
          onSwap={(delta) => {
            const to = selectedCell + delta;
            if (to < 0 || to >= (layout?.count ?? 0)) return;
            updatePage((p) => {
              const photos = [...p.photos];
              [photos[selectedCell], photos[to]] = [photos[to], photos[selectedCell]];
              return { ...p, photos };
            });
            setSelectedCell(to);
          }}
          onClose={clearSelection}
        />
      ) : textSelected ? (
        <PageTextTools page={page} onChange={updatePage} onClose={clearSelection} />
      ) : null}

      {/* 道具の切り替え */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {TABS.map((t) => (
          <Chip key={t.key} label={t.label} icon={t.icon} selected={tab === t.key} onPress={() => setTab(t.key)} />
        ))}
      </ScrollView>

      <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {tab === 'template' && (
          <TemplatePanel page={page} urls={urls} onPick={(t) => updatePage((p) => withTemplate(p, t))} />
        )}
        {tab === 'layout' && <LayoutPanel page={page} onPick={(id) => updatePage((p) => withLayout(p, id))} />}
        {tab === 'photo' && (
          <PhotoPanel
            page={page}
            onDevice={() => pickFromDevice({ kind: 'cells' })}
            onAlbum={() => setPicker({ kind: 'cells' })}
            onFrame={(frame) => updatePage((p) => ({ ...p, frame }))}
            onClearAll={() => updatePage((p) => ({ ...p, photos: p.photos.map(() => null) }))}
          />
        )}
        {tab === 'background' && (
          <BackgroundPanel
            page={page}
            onChange={(bg) => updatePage((p) => ({ ...p, bg: { ...p.bg, ...bg } }))}
            onPhotoDevice={() => pickFromDevice({ kind: 'background' })}
            onPhotoAlbum={() => setPicker({ kind: 'background' })}
          />
        )}
        {tab === 'sticker' && <StickerPanel ink={ink} onInk={setInk} onAdd={addItem} />}
        {tab === 'text' && <TextPanel ink={ink} onInk={setInk} onAdd={addItem} />}
      </View>

      {isAuthor && <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          公開範囲
        </AppText>
        <SegmentedControl<Visibility>
          value={visibility}
          onChange={(v) => { setVisibility(v); setDirty(true); }}
          options={[
            { value: 'space', label: 'メンバー全員', icon: 'people-outline' },
            { value: 'private', label: '自分だけ', icon: 'lock-closed-outline' },
          ]}
        />
        <AppText variant="small" color="textTertiary">
          {visibility === 'space'
            ? 'メンバー全員が見られて、みんなで書き直せます（共同編集）。'
            : 'あなただけが見られます。'}
        </AppText>
      </View>}

      <Button title={doc ? '変更を保存' : '保存する'} icon="checkmark" onPress={save} loading={busy === 'save'} />
      {doc && onCancel && <Button title="保存せずに戻る" variant="ghost" icon="arrow-undo-outline" onPress={cancel} />}
      {canDelete && doc && (
        <Button title="ノートを削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
      )}
      </View>
      </ScrollView>

      <AlbumPhotoPicker
        visible={picker !== null}
        limit={picker?.kind === 'background' ? 1 : Math.min(MAX_PHOTOS_PER_PAGE, Math.max(1, targetCells().length))}
        onClose={() => setPicker(null)}
        onPick={pickFromAlbum}
      />
    </View>
  );
}

// ---------------------------------------------------------------------
// 小さな部品
// ---------------------------------------------------------------------
function SmallButton({
  icon,
  label,
  onPress,
  disabled,
  active,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [
        styles.smallButton,
        {
          backgroundColor: active ? theme.primarySoft : theme.surfaceMuted,
          opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
        },
      ]}>
      <Ionicons name={icon} size={18} color={active ? theme.primary : theme.text} />
    </Pressable>
  );
}

function LabeledButton({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.labeled,
        { backgroundColor: theme.surfaceMuted, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}>
      <Ionicons name={icon} size={20} color={theme.primary} />
      <AppText variant="small" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function InkPicker({ value, onChange, auto }: { value: InkKey | undefined; onChange: (ink: InkKey | undefined) => void; auto?: boolean }) {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
      {auto && (
        <Pressable
          accessibilityRole="radio"
          accessibilityLabel="自動"
          accessibilityState={{ selected: value === undefined }}
          onPress={() => onChange(undefined)}
          style={[styles.swatch, styles.autoSwatch, { borderColor: value === undefined ? theme.primary : theme.border }]}>
          <AppText variant="small" color="textSecondary">
            自動
          </AppText>
        </Pressable>
      )}
      {InkOrder.map((key) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityLabel={Inks[key].label}
          accessibilityState={{ selected: value === key }}
          onPress={() => onChange(key)}
          style={[
            styles.swatch,
            {
              backgroundColor: Inks[key].color,
              borderColor: value === key ? theme.primary : theme.border,
              borderWidth: value === key ? 3 : 1,
            },
          ]}
        />
      ))}
    </ScrollView>
  );
}

function PanelTitle({ children }: { children: string }) {
  return (
    <AppText variant="label" color="textSecondary">
      {children}
    </AppText>
  );
}

// ---------------------------------------------------------------------
// 選んだ飾りの道具
// ---------------------------------------------------------------------
function ItemTools({
  item,
  onChange,
  onFront,
  onDuplicate,
  onDelete,
  onClose,
}: {
  item: DecoItem;
  onChange: (update: (current: DecoItem) => DecoItem) => void;
  onFront: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const type = useTypography();
  const step = item.type === 'text' ? 0.006 : 0.03;
  const min = item.type === 'text' ? 0.02 : 0.04;
  const max = item.type === 'text' ? 0.16 : 1;
  return (
    <View style={[styles.tools, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
      <View style={styles.toolsHeader}>
        <AppText variant="label" color="primary" style={styles.flex}>
          {item.type === 'text' ? '文字' : 'シール'}を編集中（ページの上でドラッグして動かせます）
        </AppText>
        <SmallButton icon="close" label="選ぶのをやめる" onPress={onClose} />
      </View>
      {item.type === 'text' && (
        <>
          <TextInput
            value={item.text ?? ''}
            onChangeText={(text) => onChange((i) => ({ ...i, text }))}
            maxLength={ITEM_TEXT_MAX}
            placeholder="文字を入力"
            placeholderTextColor={theme.textTertiary}
            style={[styles.inlineInput, type.body, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {TextStyleOrder.map((key) => (
              <Chip key={key} label={TextStyles[key].label} selected={item.key === key} onPress={() => onChange((i) => ({ ...i, key }))} />
            ))}
          </ScrollView>
        </>
      )}
      <View style={styles.toolRow}>
        <SmallButton icon="remove" label="小さく" onPress={() => onChange((i) => ({ ...i, s: Math.max(min, +(i.s - step).toFixed(3)) }))} />
        <SmallButton icon="add" label="大きく" onPress={() => onChange((i) => ({ ...i, s: Math.min(max, +(i.s + step).toFixed(3)) }))} />
        <SmallButton icon="arrow-undo-outline" label="左に回す" onPress={() => onChange((i) => ({ ...i, r: i.r - 15 }))} />
        <SmallButton icon="arrow-redo-outline" label="右に回す" onPress={() => onChange((i) => ({ ...i, r: i.r + 15 }))} />
        {item.type === 'icon' && (
          <SmallButton icon="ellipse-outline" label="丸いバッジ" active={item.badge} onPress={() => onChange((i) => ({ ...i, badge: i.badge ? undefined : true }))} />
        )}
        <SmallButton icon="arrow-up-circle-outline" label="いちばん前へ" onPress={onFront} />
        <SmallButton icon="copy-outline" label="複製" onPress={onDuplicate} />
        <SmallButton icon="trash-outline" label="削除" onPress={onDelete} />
      </View>
      <InkPicker value={item.color} onChange={(color) => color && onChange((i) => ({ ...i, color }))} />
    </View>
  );
}

function CellTools({
  index,
  count,
  hasPhoto,
  onDevice,
  onAlbum,
  onClear,
  onSwap,
  onClose,
}: {
  index: number;
  count: number;
  hasPhoto: boolean;
  onDevice: () => void;
  onAlbum: () => void;
  onClear: () => void;
  onSwap: (delta: number) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.tools, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
      <View style={styles.toolsHeader}>
        <AppText variant="label" color="primary" style={styles.flex}>
          写真の枠 {index + 1}
        </AppText>
        <SmallButton icon="close" label="選ぶのをやめる" onPress={onClose} />
      </View>
      <View style={styles.toolRow}>
        <LabeledButton icon="phone-portrait-outline" label="端末から" onPress={onDevice} />
        <LabeledButton icon="albums-outline" label="アルバムから" onPress={onAlbum} />
        <LabeledButton icon="close-circle-outline" label="外す" onPress={onClear} disabled={!hasPhoto} />
      </View>
      <View style={styles.toolRow}>
        <AppText variant="small" color="textSecondary" style={styles.flex}>
          となりの枠と入れ替え
        </AppText>
        <SmallButton icon="chevron-back" label="前の枠と入れ替え" onPress={() => onSwap(-1)} disabled={index === 0} />
        <SmallButton icon="chevron-forward" label="次の枠と入れ替え" onPress={() => onSwap(1)} disabled={index >= count - 1} />
      </View>
    </View>
  );
}

function PageTextTools({ page, onChange, onClose }: { page: NotePage; onChange: (update: (p: NotePage) => NotePage) => void; onClose: () => void }) {
  const theme = useTheme();
  const type = useTypography();
  return (
    <View style={[styles.tools, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
      <View style={styles.toolsHeader}>
        <AppText variant="label" color="primary" style={styles.flex}>
          ページの文字
        </AppText>
        <SmallButton icon="close" label="閉じる" onPress={onClose} />
      </View>
      <TextInput
        value={page.text}
        onChangeText={(text) => onChange((p) => ({ ...p, text }))}
        multiline
        maxLength={PAGE_TEXT_MAX}
        autoFocus
        placeholder="思い出を書きましょう"
        placeholderTextColor={theme.textTertiary}
        style={[styles.inlineInput, styles.multiline, type.body, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
      />
      <View style={styles.toolRow}>
        {(Object.keys(PageTextSizes) as TextSize[]).map((size) => (
          <Chip key={size} label={`文字 ${PageTextSizes[size].label}`} selected={page.textSize === size} onPress={() => onChange((p) => ({ ...p, textSize: size }))} />
        ))}
        <Chip label="左よせ" icon="reorder-three-outline" selected={page.textAlign === 'left'} onPress={() => onChange((p) => ({ ...p, textAlign: 'left' }))} />
        <Chip label="中央" icon="menu-outline" selected={page.textAlign === 'center'} onPress={() => onChange((p) => ({ ...p, textAlign: 'center' }))} />
      </View>
      <InkPicker auto value={page.textColor} onChange={(textColor) => onChange((p) => ({ ...p, textColor }))} />
    </View>
  );
}

// ---------------------------------------------------------------------
// 道具のパネル
// ---------------------------------------------------------------------
function TemplatePanel({ page, urls, onPick }: { page: NotePage; urls: Record<string, string>; onPick: (t: (typeof DecoTemplates)[number]) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.panelBody}>
      <PanelTitle>デザインのテンプレート（背景・写真のふち・飾りがまとめて変わります）</PanelTitle>
      <View style={styles.wrap}>
        {DecoTemplates.map((t) => {
          const selected = page.template === t.key;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="button"
              accessibilityLabel={t.label}
              onPress={() => onPick(t)}
              style={({ pressed }) => [styles.templateCell, { opacity: pressed ? 0.7 : 1 }]}>
              <View style={[styles.templateFrame, { borderColor: selected ? theme.primary : 'transparent' }]}>
                <NotePageView page={withTemplate({ ...page, text: '' }, t)} width={84} urls={urls} thumbs />
              </View>
              <AppText variant="small" color={selected ? 'primary' : 'textSecondary'} numberOfLines={1} style={styles.center}>
                {t.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function LayoutThumb({ layout, selected }: { layout: PhotoLayout; selected: boolean }) {
  const theme = useTheme();
  const W = 56;
  const H = W * PAGE_RATIO;
  return (
    <Svg width={W} height={H}>
      <Rect x={0.5} y={0.5} width={W - 1} height={H - 1} rx={3} fill={theme.background} stroke={selected ? theme.primary : theme.border} strokeWidth={selected ? 2 : 1} />
      {layout.cells.map((c, i) => (
        <Rect
          key={i}
          x={c.x * W}
          y={c.y * H}
          width={c.w * W}
          height={c.h * H}
          rx={1}
          fill={selected ? theme.primary : theme.textTertiary}
          opacity={selected ? 0.75 : 0.55}
          transform={c.r ? `rotate(${c.r} ${(c.x + c.w / 2) * W} ${(c.y + c.h / 2) * H})` : undefined}
        />
      ))}
      {layout.text &&
        Array.from({ length: Math.max(1, Math.min(4, Math.floor((layout.text.h * H) / 5))) }, (_, i) => (
          <Line
            key={`t${i}`}
            x1={layout.text!.x * W}
            x2={(layout.text!.x + layout.text!.w * (i % 2 ? 0.7 : 0.95)) * W}
            y1={layout.text!.y * H + 3 + i * 5}
            y2={layout.text!.y * H + 3 + i * 5}
            stroke={theme.textTertiary}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        ))}
    </Svg>
  );
}

function LayoutPanel({ page, onPick }: { page: NotePage; onPick: (id: string) => void }) {
  const current = findLayout(page.layout);
  const [count, setCount] = useState(current?.count ?? 1);
  const list = layoutsFor(count);
  return (
    <View style={styles.panelBody}>
      <PanelTitle>写真の枚数</PanelTitle>
      <View style={styles.wrapTight}>
        {Array.from({ length: MAX_PHOTOS_PER_PAGE + 1 }, (_, n) => (
          <Chip key={n} label={n === 0 ? '文字だけ' : `${n}枚`} selected={count === n} onPress={() => setCount(n)} />
        ))}
      </View>
      <PanelTitle>{`配置の型（${list.length}種類）`}</PanelTitle>
      <View style={styles.wrap}>
        {list.map((layout) => (
          <Pressable
            key={layout.id}
            accessibilityRole="button"
            accessibilityLabel={layout.label}
            onPress={() => onPick(layout.id)}
            style={({ pressed }) => [styles.layoutCell, { opacity: pressed ? 0.6 : 1 }]}>
            <LayoutThumb layout={layout} selected={layout.id === page.layout} />
            <AppText variant="small" color="textTertiary" numberOfLines={1} style={styles.center}>
              {layout.label}
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function PhotoPanel({
  page,
  onDevice,
  onAlbum,
  onFrame,
  onClearAll,
}: {
  page: NotePage;
  onDevice: () => void;
  onAlbum: () => void;
  onFrame: (frame: NotePage['frame']) => void;
  onClearAll: () => void;
}) {
  const count = findLayout(page.layout)?.count ?? 0;
  const filled = page.photos.filter(Boolean).length;
  return (
    <View style={styles.panelBody}>
      <PanelTitle>{count ? `写真（${filled} / ${count} 枚）` : '写真（「配置」で枚数を選んでください）'}</PanelTitle>
      <AppText variant="small" color="textTertiary">
        空いている枠に順番に入ります。ページの枠をタップすると、その枠だけ入れ替えられます。
      </AppText>
      <View style={styles.toolRow}>
        <LabeledButton icon="phone-portrait-outline" label="端末から" onPress={onDevice} disabled={!count} />
        <LabeledButton icon="albums-outline" label="アルバムから" onPress={onAlbum} disabled={!count} />
        <LabeledButton icon="close-circle-outline" label="ぜんぶ外す" onPress={onClearAll} disabled={!filled} />
      </View>
      <PanelTitle>写真のふち</PanelTitle>
      <View style={styles.wrapTight}>
        {FrameOrder.map((frame) => (
          <Chip key={frame} label={Frames[frame].label} selected={page.frame === frame} onPress={() => onFrame(frame)} />
        ))}
      </View>
    </View>
  );
}

function BackgroundPanel({
  page,
  onChange,
  onPhotoDevice,
  onPhotoAlbum,
}: {
  page: NotePage;
  onChange: (bg: Partial<NotePage['bg']>) => void;
  onPhotoDevice: () => void;
  onPhotoAlbum: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.panelBody}>
      <PanelTitle>背景の柄</PanelTitle>
      <View style={styles.wrapTight}>
        {BackgroundOrder.map((kind) => (
          <Chip
            key={kind}
            label={Backgrounds[kind].label}
            icon={Backgrounds[kind].icon}
            selected={page.bg.kind === kind}
            onPress={() => (kind === 'photo' && !page.bg.photo ? onPhotoDevice() : onChange({ kind }))}
          />
        ))}
      </View>
      {page.bg.kind === 'photo' && (
        <View style={styles.toolRow}>
          <LabeledButton icon="phone-portrait-outline" label="端末の写真" onPress={onPhotoDevice} />
          <LabeledButton icon="albums-outline" label="アルバムから" onPress={onPhotoAlbum} />
        </View>
      )}
      <PanelTitle>紙の色</PanelTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
        {PaperOrder.map((key) => {
          const selected = page.bg.paper === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={Papers[key].label}
              accessibilityState={{ selected }}
              onPress={() => onChange({ paper: key })}
              style={styles.paperOption}>
              <View
                style={[
                  styles.paperSwatch,
                  {
                    backgroundColor: Papers[key].color,
                    borderColor: selected ? theme.primary : theme.border,
                    borderWidth: selected ? 3 : 1,
                  },
                ]}
              />
              <AppText variant="small" color={selected ? 'primary' : 'textTertiary'} numberOfLines={1}>
                {Papers[key].label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function StickerPanel({ ink, onInk, onAdd }: { ink: InkKey; onInk: (ink: InkKey) => void; onAdd: (seed: Omit<DecoItem, 'id' | 'x' | 'y'>) => void }) {
  const theme = useTheme();
  const [group, setGroup] = useState<string>('shape');
  const icons = IconStickerGroups.find((g) => g.key === group)?.icons ?? [];
  const color = Inks[ink].color;
  return (
    <View style={styles.panelBody}>
      <PanelTitle>色（シールを選んでいるときは、その色が変わります）</PanelTitle>
      <InkPicker value={ink} onChange={(value) => value && onInk(value)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        <Chip label="テープ・形" selected={group === 'shape'} onPress={() => setGroup('shape')} />
        {IconStickerGroups.map((g) => (
          <Chip key={g.key} label={g.label} selected={group === g.key} onPress={() => setGroup(g.key)} />
        ))}
      </ScrollView>
      <View style={styles.stickerGrid}>
        {group === 'shape'
          ? ShapeOrder.map((shape) => (
              <Pressable
                key={shape}
                accessibilityRole="button"
                accessibilityLabel={Shapes[shape].label}
                onPress={() =>
                  onAdd({ type: 'shape', key: shape, s: shape.startsWith('tape') || shape === 'garland' ? 0.36 : shape === 'dotline' || shape === 'wave' || shape === 'underline' ? 0.3 : 0.18, r: 0, color: ink })
                }
                style={({ pressed }) => [styles.stickerCell, { backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.6 : 1 }]}>
                <ShapeSticker shape={shape} color={color === '#FFFFFF' ? theme.textTertiary : color} width={40} />
              </Pressable>
            ))
          : icons.map((name) => (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityLabel={name}
                onPress={() => onAdd({ type: 'icon', key: name, s: 0.12, r: 0, color: ink })}
                style={({ pressed }) => [styles.stickerCell, { backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.6 : 1 }]}>
                <Ionicons name={name} size={28} color={color === '#FFFFFF' ? theme.textTertiary : color} />
              </Pressable>
            ))}
      </View>
    </View>
  );
}

function TextPanel({ ink, onInk, onAdd }: { ink: InkKey; onInk: (ink: InkKey) => void; onAdd: (seed: Omit<DecoItem, 'id' | 'x' | 'y'>) => void }) {
  const theme = useTheme();
  const type = useTypography();
  const [value, setValue] = useState('');
  const [style, setStyle] = useState<TextStyleKey>('label');
  return (
    <View style={styles.panelBody}>
      <PanelTitle>文字を置く</PanelTitle>
      <TextInput
        value={value}
        onChangeText={setValue}
        maxLength={ITEM_TEXT_MAX}
        placeholder={`例：${TextStyles[style].sample}`}
        placeholderTextColor={theme.textTertiary}
        style={[styles.inlineInput, type.body, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
      />
      <PanelTitle>スタイル</PanelTitle>
      <View style={styles.wrapTight}>
        {TextStyleOrder.map((key) => (
          <Chip key={key} label={TextStyles[key].label} selected={style === key} onPress={() => setStyle(key)} />
        ))}
      </View>
      <PanelTitle>色</PanelTitle>
      <InkPicker value={ink} onChange={(v) => v && onInk(v)} />
      <Button
        title="ページに置く"
        icon="add"
        variant="secondary"
        compact
        onPress={() => {
          onAdd({ type: 'text', key: style, text: value.trim() || TextStyles[style].sample, s: style === 'bold' || style === 'outline' ? 0.06 : 0.045, r: 0, color: ink });
          setValue('');
        }}
      />
      <AppText variant="small" color="textTertiary">
        ページの写真の下などにある文字の欄は、ページの上でタップすると書けます。
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  coBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.two + 2,
  },
  root: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  inner: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  center: { textAlign: 'center' },
  field: { gap: Spacing.one + 2 },
  headerSave: { paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  pagesRow: { marginHorizontal: -Spacing.one },
  pageStrip: { gap: Spacing.two, paddingHorizontal: Spacing.one, alignItems: 'flex-start' },
  thumb: { borderRadius: Radius.small, overflow: 'hidden', borderWidth: 2, padding: 2, gap: 2 },
  addPage: {
    borderRadius: Radius.small,
    width: 54,
    height: 68,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  pageTools: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pageWrap: { width: '100%' },
  smallButton: { width: 36, height: 36, borderRadius: Radius.small, alignItems: 'center', justifyContent: 'center' },
  labeled: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
  },
  tools: { borderWidth: 1, borderRadius: Radius.large, padding: Spacing.three, gap: Spacing.two + 2 },
  toolsHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  inlineInput: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  tabs: { gap: Spacing.two },
  chipsRow: { gap: Spacing.two },
  panel: { borderWidth: 1, borderRadius: Radius.large, padding: Spacing.three },
  panelBody: { gap: Spacing.two + 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  wrapTight: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatches: { gap: Spacing.two, paddingVertical: 2 },
  swatch: { width: 30, height: 30 },
  autoSwatch: { borderRadius: Radius.round, width: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  paperOption: { alignItems: 'center', gap: 2, width: 52 },
  paperSwatch: { width: 40, height: 40, borderRadius: Radius.small },
  templateCell: { width: 90, gap: 2 },
  templateFrame: { borderRadius: Radius.medium, overflow: 'hidden', borderWidth: 2, padding: 1 },
  layoutCell: { width: 64, alignItems: 'center', gap: 2 },
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  stickerCell: { width: 52, height: 52, borderRadius: Radius.medium, alignItems: 'center', justifyContent: 'center' },
});
