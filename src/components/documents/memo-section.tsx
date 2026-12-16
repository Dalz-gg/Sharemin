/**
 * メモ：スペースで 1 枚のホワイトボード
 *   ・付箋を貼って、ドラッグで動かせる（動かしている様子は、ほかの人にもすぐ見える）
 *   ・ペンで手書きできる。消しゴムでなぞると線が消える
 *   ・メンバー全員に公開の付箋は、だれでも書き直せる
 */
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppText, Button, Chip, Icon, SegmentedControl } from '@/components/ui';
import { FontFamily, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import {
  addStroke,
  BOARD_MIN_HEIGHT,
  clearStrokes,
  deleteStrokes,
  fetchStrokes,
  openBoardChannel,
  PenColors,
  PenWidths,
  StickyColorOrder,
  StickyColors,
  stickyContent,
  stickyOf,
  StickySizes,
  strokePath,
  type BoardChannel,
  type BoardMove,
  type PenWidth,
  type Sticky,
  type StickyColor,
  type StickySize,
  type Stroke,
} from '@/lib/board';
import { confirm } from '@/lib/confirm';
import { createDocument, deleteDocument, formatUpdated, updateDocument, type Document } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import { useAppTheme } from '@/lib/theme-context';

import { useDrag } from './use-drag';

type Props = {
  docs: Document[];
  /** 一覧を手元で書き換える（保存を待たずにすぐ反映するため） */
  setDocs: (update: (current: Document[]) => Document[]) => void;
  onError: (message: string | null) => void;
  reload: () => void;
};

type Mode = 'move' | 'pen' | 'eraser';

type Editing = { id: string | null; text: string; sticky: Sticky; pinned: boolean };

const MAX_POINTS = 1600;

/** Web で、指で動かす・書くときにブラウザがスクロールしないようにする */
const noBrowserGesture = (Platform.OS === 'web' ? { touchAction: 'none', userSelect: 'none' } : {}) as ViewStyle;

export function MemoSection({ docs, setDocs, onError, reload }: Props) {
  const theme = useTheme();
  const { scheme } = useAppTheme();
  const userId = useUserId();
  const { spaceId, members } = useSpace();
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');

  const [width, setWidth] = useState(0);
  const [mode, setMode] = useState<Mode>('move');
  const [penColor, setPenColor] = useState<string>(PenColors[0]);
  const [penWidth, setPenWidth] = useState<PenWidth>('normal');
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawing, setDrawing] = useState<number[] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [live, setLive] = useState<Record<string, BoardMove>>({});
  const [editing, setEditing] = useState<Editing | null>(null);
  const [scrollY, setScrollY] = useState(0);
  const channel = useRef<BoardChannel | null>(null);

  // ボードを開いている間は、右へのスワイプで前の画面に戻らないようにする
  // （付箋を動かしたり、ペンで書いたりするときの誤操作を防ぐ）
  const navigation = useNavigation();
  useFocusEffect(
    useCallback(() => {
      const parents: { setOptions: (options: object) => void }[] = [];
      for (let nav = navigation.getParent(); nav; nav = nav.getParent()) parents.push(nav);
      parents.forEach((nav) => nav.setOptions({ gestureEnabled: false }));
      return () => parents.forEach((nav) => nav.setOptions({ gestureEnabled: true }));
    }, [navigation]),
  );

  // --- 手書きの線とリアルタイム ---
  function loadStrokes() {
    fetchStrokes(spaceId)
      .then(setStrokes)
      .catch((e) => onError(toMessage(e)));
  }

  useEffect(() => {
    let active = true;
    const load = () =>
      fetchStrokes(spaceId)
        .then((list) => active && setStrokes(list))
        .catch((e) => active && onError(toMessage(e)));
    load();
    const opened = openBoardChannel(spaceId, {
      onStrokesChange: load,
      onMove: (move) => setLive((current) => ({ ...current, [move.id]: move })),
      onDrop: (id) =>
        setLive((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        }),
    });
    channel.current = opened;
    return () => {
      active = false;
      opened.close();
      channel.current = null;
    };
  }, [spaceId, onError]);

  // --- 付箋の並び（新しく触ったものが上） ---
  const ordered = docs
    .map((doc, i) => ({ doc, sticky: stickyOf(doc, docs.length - 1 - i) }))
    .sort((a, b) => a.doc.updated_at.localeCompare(b.doc.updated_at));

  const boardHeight = Math.max(
    BOARD_MIN_HEIGHT,
    ...ordered.map(({ sticky }) => sticky.y + StickySizes[sticky.size] + 0.3),
    ...strokes.map((s) => Math.max(...s.points.filter((_, i) => i % 2 === 1)) + 0.2),
  );

  // --- 付箋を動かす・書く ---
  async function moveSticky(doc: Document, sticky: Sticky) {
    const content = stickyContent(sticky);
    const now = new Date().toISOString();
    setDocs((current) => current.map((d) => (d.id === doc.id ? { ...d, content, updated_at: now } : d)));
    try {
      await updateDocument(doc.id, { content });
    } catch (e) {
      onError(toMessage(e));
      reload();
    } finally {
      channel.current?.sendDrop(doc.id);
    }
  }

  function openNew() {
    const W = width || 1;
    const y = Math.max(0.04, scrollY / W + 0.08);
    const offset = (docs.length % 4) * 0.04;
    setEditing({ id: null, text: '', pinned: false, sticky: { x: 0.08 + offset, y: y + offset, color: 'yellow', size: 'm' } });
  }

  function openEdit(doc: Document, sticky: Sticky) {
    setEditing({ id: doc.id, text: doc.body, pinned: doc.pinned, sticky });
  }

  const canDelete = (doc: Document) => doc.created_by === userId || (isOwner && doc.visibility === 'space');
  const canMove = (doc: Document) => !doc.pinned && (doc.created_by === userId || doc.visibility === 'space');

  // --- 手書き ---
  const drawingRef = useRef<number[] | null>(null);
  const erased = useRef<Set<string>>(new Set());

  const point = (e: GestureResponderEvent): [number, number] => [
    Math.round((e.nativeEvent.locationX / width) * 1000) / 1000,
    Math.round((e.nativeEvent.locationY / width) * 1000) / 1000,
  ];

  function eraseAt([x, y]: [number, number]) {
    const hit = strokes.filter((s) => {
      if (erased.current.has(s.id)) return false;
      const reach = 0.025 + s.width / 2;
      for (let i = 0; i < s.points.length; i += 2) {
        if (Math.abs(s.points[i] - x) < reach && Math.abs(s.points[i + 1] - y) < reach) return true;
      }
      return false;
    });
    if (!hit.length) return;
    hit.forEach((s) => erased.current.add(s.id));
    setStrokes((current) => current.filter((s) => !erased.current.has(s.id)));
  }

  function finishStroke() {
    const points = drawingRef.current;
    drawingRef.current = null;
    setDrawing(null);
    if (!points || points.length < 2) return;
    const temp: Stroke = {
      id: `temp-${Date.now()}`,
      space_id: spaceId,
      points,
      color: penColor,
      width: PenWidths[penWidth],
      created_by: userId,
      created_at: new Date().toISOString(),
    };
    setStrokes((current) => [...current, temp]);
    addStroke(spaceId, points, penColor, PenWidths[penWidth])
      .then((saved) => setStrokes((current) => current.map((s) => (s.id === temp.id ? saved : s))))
      .catch((e) => {
        onError(toMessage(e));
        setStrokes((current) => current.filter((s) => s.id !== temp.id));
      });
  }

  function finishErase() {
    const ids = [...erased.current].filter((id) => !id.startsWith('temp-'));
    erased.current = new Set();
    deleteStrokes(ids).catch((e) => {
      onError(toMessage(e));
      loadStrokes();
    });
  }

  const penHandlers = useDrag({
    enabled: mode !== 'move' && width > 0,
    onStart: (e) => {
      if (mode === 'pen') {
        drawingRef.current = point(e);
        setDrawing(drawingRef.current);
      } else {
        erased.current = new Set();
        eraseAt(point(e));
      }
    },
    onMove: (_dx, _dy, e) => {
      if (mode === 'eraser') return eraseAt(point(e));
      const current = drawingRef.current;
      if (!current || current.length >= MAX_POINTS) return;
      const [x, y] = point(e);
      if (Math.hypot(x - current[current.length - 2], y - current[current.length - 1]) < 0.004) return;
      drawingRef.current = [...current, x, y];
      setDrawing(drawingRef.current);
    },
    onEnd: () => (mode === 'pen' ? finishStroke() : finishErase()),
  });

  async function clearAll() {
    if (!(await confirm('手書きを全部消す', 'ホワイトボードの手書きの線を、みんなの分もすべて消しますか？付箋は残ります。', '消す'))) return;
    setStrokes([]);
    try {
      await clearStrokes(spaceId);
    } catch (e) {
      onError(toMessage(e));
      loadStrokes();
    }
  }

  const boardBg = scheme === 'dark' ? '#E6E6E1' : '#FCFCFA';
  const dotColor = scheme === 'dark' ? '#C9C9C2' : '#E1E1DA';

  return (
    <View style={styles.flex}>
      <View style={styles.toolbar}>
        <View style={styles.toolbarRow}>
          <View style={styles.flex}>
            <SegmentedControl<Mode>
              value={mode}
              onChange={setMode}
              options={[
                { value: 'move', label: '付箋', icon: 'hand-left-outline' },
                { value: 'pen', label: 'ペン', icon: 'brush-outline' },
                { value: 'eraser', label: '消す', icon: 'backspace-outline' },
              ]}
            />
          </View>
        </View>
        {mode === 'move' && (
          <View style={styles.toolbarRow}>
            <View style={styles.flex}>
              <Button title="付箋を貼る" icon="add" compact onPress={openNew} />
            </View>
            <View style={[styles.liveBadge, { backgroundColor: theme.primarySoft }]}>
              <View style={[styles.liveDot, { backgroundColor: theme.primary }]} />
              <AppText variant="small" color="primary">
                みんなで編集中
              </AppText>
            </View>
          </View>
        )}
        {mode === 'pen' && (
          <View style={styles.toolbarRow}>
            {PenColors.map((color) => (
              <Pressable
                key={color}
                accessibilityRole="radio"
                accessibilityState={{ selected: penColor === color }}
                accessibilityLabel="ペンの色"
                onPress={() => setPenColor(color)}
                style={[
                  styles.penSwatch,
                  { backgroundColor: color, borderColor: penColor === color ? theme.primary : theme.border, borderWidth: penColor === color ? 3 : 1 },
                ]}
              />
            ))}
            <View style={styles.flex} />
            {(Object.keys(PenWidths) as PenWidth[]).map((key) => (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityLabel={key === 'thin' ? '細い' : key === 'bold' ? '太い' : 'ふつう'}
                accessibilityState={{ selected: penWidth === key }}
                onPress={() => setPenWidth(key)}
                style={[styles.widthOption, { backgroundColor: penWidth === key ? theme.primarySoft : theme.surfaceMuted }]}>
                <View style={{ width: PenWidths[key] * 900, height: PenWidths[key] * 900, borderRadius: 20, backgroundColor: penColor }} />
              </Pressable>
            ))}
          </View>
        )}
        {mode === 'eraser' && (
          <View style={styles.toolbarRow}>
            <AppText variant="small" color="textSecondary" style={styles.flex}>
              消したい線をなぞってください。
            </AppText>
            <Button title="全部消す" icon="trash-outline" variant="danger" compact onPress={clearAll} disabled={!strokes.length} />
          </View>
        )}
      </View>

      {editing && (
        <StickyEditor
          editing={editing}
          setEditing={setEditing}
          canDelete={editing.id ? canDelete(docs.find((d) => d.id === editing.id) ?? ({} as Document)) : false}
          canPin={!editing.id || docs.find((d) => d.id === editing.id)?.created_by === userId}
          onSaved={(saved) => {
            setDocs((current) => [saved, ...current.filter((d) => d.id !== saved.id)]);
          }}
          onDeleted={(id) => setDocs((current) => current.filter((d) => d.id !== id))}
          onError={onError}
        />
      )}

      <ScrollView
        style={styles.flex}
        scrollEnabled={mode === 'move' && !dragging}
        onScroll={(e) => setScrollY(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled">
        <View
          onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}
          style={[styles.board, { height: width * boardHeight, backgroundColor: boardBg }]}>
          {width > 0 && (
            <>
              <Svg width={width} height={width * boardHeight} style={StyleSheet.absoluteFill} pointerEvents="none">
                {Array.from({ length: Math.floor(boardHeight * 16) * 16 }, (_, i) => (
                  <Circle key={i} cx={((i % 16) + 0.5) * (width / 16)} cy={(Math.floor(i / 16) + 0.5) * (width / 16)} r={1.1} fill={dotColor} />
                ))}
              </Svg>

              {ordered.length === 0 && strokes.length === 0 && (
                <View style={styles.boardEmpty} pointerEvents="none">
                  <Icon name="easel-outline" size={40} color="textTertiary" />
                  <Text style={[Typography.body, styles.boardEmptyText]}>
                    みんなのホワイトボードです。{'\n'}「付箋を貼る」やペンで書いてみましょう。
                  </Text>
                </View>
              )}

              {ordered.map(({ doc, sticky }) => {
                const moving = live[doc.id];
                return (
                  <StickyNote
                    key={doc.id}
                    doc={doc}
                    sticky={moving ? { ...sticky, x: moving.x, y: moving.y } : sticky}
                    W={width}
                    remoteMoving={Boolean(moving)}
                    movable={mode === 'move' && canMove(doc)}
                    tappable={mode === 'move'}
                    onDragState={setDragging}
                    onDragMove={(x, y) => channel.current?.sendMove({ id: doc.id, x, y })}
                    onDrop={(x, y) => moveSticky(doc, { ...sticky, x, y })}
                    onPress={() => openEdit(doc, sticky)}
                  />
                );
              })}

              <Svg width={width} height={width * boardHeight} style={StyleSheet.absoluteFill} pointerEvents="none">
                {strokes.map((s) => (
                  <Path key={s.id} d={strokePath(s.points, width)} stroke={s.color} strokeWidth={s.width * width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                ))}
                {drawing && (
                  <Path d={strokePath(drawing, width)} stroke={penColor} strokeWidth={PenWidths[penWidth] * width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                )}
              </Svg>

              {mode !== 'move' && <View style={[StyleSheet.absoluteFill, noBrowserGesture]} {...penHandlers} />}
            </>
          )}
        </View>
        <AppText variant="small" color="textTertiary" style={styles.footnote}>
          付箋をタップすると書き直せます。ピン留めした付箋は動きません。
        </AppText>
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------
// 付箋 1 枚
// ---------------------------------------------------------------------
function StickyNote({
  doc,
  sticky,
  W,
  remoteMoving,
  movable,
  tappable,
  onDragState,
  onDragMove,
  onDrop,
  onPress,
}: {
  doc: Document;
  sticky: Sticky;
  W: number;
  remoteMoving: boolean;
  movable: boolean;
  tappable: boolean;
  onDragState: (dragging: boolean) => void;
  onDragMove: (x: number, y: number) => void;
  onDrop: (x: number, y: number) => void;
  onPress: () => void;
}) {
  const { memberName } = useSpace();
  const [offset, setOffset] = useState<{ dx: number; dy: number } | null>(null);
  const target = (dx: number, dy: number) =>
    [Math.min(0.95, Math.max(0, sticky.x + dx / W)), Math.max(0, sticky.y + dy / W)] as const;
  const drag = useDrag({
    enabled: tappable,
    onStart: () => {
      if (movable) onDragState(true);
    },
    onMove: (dx, dy) => {
      if (!movable || Math.abs(dx) + Math.abs(dy) <= 4) return;
      setOffset({ dx, dy });
      const [x, y] = target(dx, dy);
      onDragMove(x, y);
    },
    onEnd: (dx, dy, cancelled) => {
      onDragState(false);
      setOffset(null);
      if (cancelled) return;
      if (Math.abs(dx) + Math.abs(dy) <= 4) return onPress();
      if (!movable) return;
      const [x, y] = target(dx, dy);
      onDrop(x, y);
    },
  });

  const size = StickySizes[sticky.size] * W;
  const fontSize = Math.max(11, W * 0.036);
  const tilt = ((doc.id.charCodeAt(0) + doc.id.charCodeAt(1)) % 5) - 2;
  return (
    <View
      {...drag}
      // 指を置いた瞬間にボードのスクロールを止める
      onTouchStart={movable ? () => onDragState(true) : undefined}
      onTouchEnd={movable ? () => onDragState(false) : undefined}
      onTouchCancel={movable ? () => onDragState(false) : undefined}
      accessibilityRole="button"
      accessibilityLabel={`付箋：${doc.body.slice(0, 30)}`}
      style={[
        styles.sticky,
        movable && noBrowserGesture,
        {
          left: sticky.x * W + (offset?.dx ?? 0),
          top: sticky.y * W + (offset?.dy ?? 0),
          width: size,
          minHeight: size * 0.8,
          backgroundColor: StickyColors[sticky.color].color,
          transform: [{ rotate: `${offset ? 0 : tilt * 0.6}deg` }, { scale: offset || remoteMoving ? 1.04 : 1 }],
          boxShadow: offset || remoteMoving ? '0px 8px 18px rgba(0,0,0,0.22)' : '0px 2px 6px rgba(0,0,0,0.14)',
          zIndex: offset ? 10 : undefined,
        },
      ]}>
      {doc.pinned && (
        <View style={styles.pin}>
          <Svg width={18} height={18} viewBox="0 0 18 18">
            <Circle cx={9} cy={7} r={6} fill="#D9534F" />
            <Circle cx={7} cy={5} r={2} fill="#F2A3A1" />
          </Svg>
        </View>
      )}
      {doc.title.trim() !== '' && (
        <Text style={[styles.stickyTitle, { fontSize: fontSize * 1.05, lineHeight: fontSize * 1.45 }]} numberOfLines={1}>
          {doc.title}
        </Text>
      )}
      <Text style={[styles.stickyText, { fontSize, lineHeight: fontSize * 1.45 }]} numberOfLines={Math.max(3, Math.floor(size / (fontSize * 1.6)))}>
        {doc.body}
      </Text>
      <View style={styles.stickyMeta}>
        {doc.visibility === 'private' && <Icon name="lock-closed-outline" size={10} color="textTertiary" />}
        <Text style={[styles.stickyMetaText, { fontSize: Math.max(9, fontSize * 0.72) }]} numberOfLines={1}>
          {memberName(doc.created_by)}・{formatUpdated(doc.updated_at)}
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------
// 付箋を書く・書き直す
// ---------------------------------------------------------------------
function StickyEditor({
  editing,
  setEditing,
  canDelete,
  canPin,
  onSaved,
  onDeleted,
  onError,
}: {
  editing: Editing;
  setEditing: (update: Editing | null | ((current: Editing | null) => Editing | null)) => void;
  canDelete: boolean;
  canPin: boolean;
  onSaved: (doc: Document) => void;
  onDeleted: (id: string) => void;
  onError: (message: string | null) => void;
}) {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId } = useSpace();
  const [busy, setBusy] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 書いている途中も、少し止まったら保存して、みんなの画面に届ける
  useEffect(() => {
    if (!editing.id || !editing.text.trim()) return;
    const id = editing.id;
    const body = editing.text;
    typingTimer.current = setTimeout(() => {
      updateDocument(id, { body }).catch(() => undefined);
    }, 800);
    return () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [editing.id, editing.text]);

  async function done() {
    const body = editing.text.trim();
    if (!body) {
      setEditing(null);
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const content = stickyContent(editing.sticky);
      if (editing.id) {
        await updateDocument(editing.id, { body, content, ...(canPin ? { pinned: editing.pinned } : {}) });
      } else {
        const created = await createDocument(spaceId, 'memo', userId, { body, content, visibility: 'space', pinned: editing.pinned });
        onSaved(created);
      }
      setEditing(null);
    } catch (e) {
      onError(toMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing.id) return;
    if (!(await confirm('付箋を削除', 'この付箋をはがしますか？元に戻せません。', '削除する'))) return;
    try {
      await deleteDocument(editing.id);
      onDeleted(editing.id);
      setEditing(null);
    } catch (e) {
      onError(toMessage(e));
    }
  }

  const set = (patch: Partial<Editing>) => setEditing((current) => (current ? { ...current, ...patch } : current));
  const setSticky = (patch: Partial<Sticky>) =>
    setEditing((current) => (current ? { ...current, sticky: { ...current.sticky, ...patch } } : current));

  return (
    <View style={[styles.editor, { backgroundColor: StickyColors[editing.sticky.color].color }]}>
      <TextInput
        value={editing.text}
        onChangeText={(text) => set({ text })}
        multiline
        autoFocus
        maxLength={2000}
        placeholder="付箋に書く…"
        placeholderTextColor="rgba(60,60,60,0.45)"
        style={[styles.editorInput, Typography.body]}
      />
      <View style={styles.toolbarRow}>
        {StickyColorOrder.map((key: StickyColor) => (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={StickyColors[key].label}
            accessibilityState={{ selected: editing.sticky.color === key }}
            onPress={() => setSticky({ color: key })}
            style={[
              styles.colorDot,
              {
                backgroundColor: StickyColors[key].color,
                borderColor: editing.sticky.color === key ? theme.primary : 'rgba(0,0,0,0.15)',
                borderWidth: editing.sticky.color === key ? 3 : 1,
              },
            ]}
          />
        ))}
      </View>
      <View style={styles.toolbarRow}>
        {(['s', 'm', 'l'] as StickySize[]).map((size) => (
          <Chip key={size} label={size === 's' ? '小' : size === 'm' ? '中' : '大'} selected={editing.sticky.size === size} onPress={() => setSticky({ size })} />
        ))}
        {canPin && (
          <Chip label="ピン留め" icon={editing.pinned ? 'pin' : 'pin-outline'} selected={editing.pinned} onPress={() => set({ pinned: !editing.pinned })} />
        )}
        {editing.id && (
          <Chip
            label="詳しく"
            icon="open-outline"
            onPress={() => {
              const id = editing.id!;
              setEditing(null);
              router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: id } });
            }}
          />
        )}
      </View>
      <View style={styles.toolbarRow}>
        {canDelete && (
          <Pressable accessibilityRole="button" onPress={remove} style={styles.textButton}>
            <Text style={[Typography.label, styles.deleteText]}>はがす</Text>
          </Pressable>
        )}
        <View style={styles.flex} />
        <Pressable accessibilityRole="button" onPress={() => setEditing(null)} style={styles.textButton}>
          <Text style={[Typography.label, styles.cancelText]}>{editing.id ? '閉じる' : 'やめる'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={done}
          disabled={busy}
          style={[styles.doneButton, { backgroundColor: theme.primary, opacity: busy ? 0.5 : 1 }]}>
          <Text style={[Typography.label, { color: theme.onPrimary }]}>{editing.id ? '保存' : '貼る'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  toolbar: { gap: Spacing.two, marginBottom: Spacing.two },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, borderRadius: Radius.pill },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  penSwatch: { width: 30, height: 30, borderRadius: 15 },
  widthOption: { width: 34, height: 34, borderRadius: Radius.small, alignItems: 'center', justifyContent: 'center' },
  board: { width: '100%', borderRadius: Radius.large, overflow: 'hidden' },
  boardEmpty: { position: 'absolute', top: '22%', left: 0, right: 0, alignItems: 'center', gap: Spacing.two, padding: Spacing.four },
  boardEmptyText: { color: '#8A8F98', textAlign: 'center' },
  footnote: { textAlign: 'center', marginTop: Spacing.two, marginBottom: Spacing.three },
  sticky: { position: 'absolute', padding: Spacing.two + 2, paddingTop: Spacing.three, borderRadius: 3, gap: 2 },
  pin: { position: 'absolute', top: -6, left: '50%', marginLeft: -9 },
  stickyTitle: { fontFamily: FontFamily.bold, color: '#2F3238' },
  stickyText: { fontFamily: FontFamily.regular, color: '#2F3238' },
  stickyMeta: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 'auto', paddingTop: 4 },
  stickyMetaText: { fontFamily: FontFamily.regular, color: 'rgba(47,50,56,0.55)', flexShrink: 1 },
  editor: { borderRadius: Radius.large, padding: Spacing.three, gap: Spacing.two + 2, marginBottom: Spacing.two, boxShadow: '0px 4px 14px rgba(0,0,0,0.16)' },
  editorInput: { minHeight: 80, maxHeight: 180, color: '#2F3238', textAlignVertical: 'top', outlineStyle: 'solid', outlineWidth: 0 },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
  textButton: { paddingHorizontal: Spacing.two, paddingVertical: Spacing.two },
  deleteText: { color: '#C24A4A' },
  cancelText: { color: '#5A5E66' },
  doneButton: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.two, borderRadius: Radius.pill },
});
