import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTabBarInset } from '@/components/glass-tab-bar';
import { HomeTile, useHomeData } from '@/components/home/home-tiles';
import { MemberAvatar } from '@/components/member-avatar';
import { enterFade, exitFade, FadeInView, PressableScale } from '@/components/motion';
import { AppText, Button, Card, Icon, IconBadge, Screen, SectionTitle, type IconName } from '@/components/ui';
import { Radius, softShadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import {
  DEFAULT_HOME_TILES,
  hiddenHomeTiles,
  HomeTiles,
  readHomeTiles,
  writeHomeTiles,
  type HomeTileId,
} from '@/lib/home-tiles';
import { useSpace } from '@/lib/space-context';

const GAP = Spacing.three;
const MOVE = LinearTransition.duration(220);
/** スマホでは長押しドラッグで並び替え、Web では矢印ボタンを使う */
const DRAG_ENABLED = Platform.OS !== 'web';

type TileRect = { x: number; y: number; width: number; height: number };

const TILE_ICONS: Record<HomeTileId, IconName> = {
  today: 'calendar-clear-outline',
  photo: 'image-outline',
  talk: 'chatbubble-outline',
  anniversary: 'heart-outline',
  diary: 'book-outline',
  album: 'images-outline',
  wish: 'star-outline',
  memo: 'document-text-outline',
  countdown: 'timer-outline',
};

/** スペースのホーム（日付とあいさつ ＋ 並び替えできるタイル） */
export default function SpaceHomeTab() {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, space, members, memberName, reloadMembers } = useSpace();
  const data = useHomeData(spaceId, userId);

  // タイルの並びは端末にスペースごとに保存する
  const [tiles, setTiles] = useState<HomeTileId[]>(() => readHomeTiles(spaceId));
  const [editing, setEditing] = useState(false);
  const [width, setWidth] = useState(0);
  // 長押しドラッグ中のタイル（離した直後の戻る動きまで含む）
  const [dragId, setDragId] = useState<HomeTileId | null>(null);
  const [settlingId, setSettlingId] = useState<HomeTileId | null>(null);
  const tilesRef = useRef(tiles);
  useEffect(() => {
    tilesRef.current = tiles;
  }, [tiles]);
  const layoutsRef = useRef<Partial<Record<HomeTileId, TileRect>>>({});
  const dragRef = useRef<{
    id: HomeTileId;
    startX: number;
    startY: number;
    visualX: number;
    visualY: number;
    slots: { id: HomeTileId; rect: TileRect }[];
  } | null>(null);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragScale = useSharedValue(1);
  const dragStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.get() }, { translateY: dragY.get() }, { scale: dragScale.get() }],
  }));

  useFocusEffect(
    useCallback(() => {
      reloadMembers();
    }, [reloadMembers]),
  );

  const save = (next: HomeTileId[]) => {
    setTiles(next);
    writeHomeTiles(spaceId, next);
  };
  const move = (index: number, by: -1 | 1) => {
    const to = index + by;
    if (to < 0 || to >= tiles.length) return;
    const next = [...tiles];
    [next[index], next[to]] = [next[to], next[index]];
    save(next);
  };
  const remove = (id: HomeTileId) => save(tiles.filter((t) => t !== id));
  const add = (id: HomeTileId) => save([...tiles, id]);

  // ---- 長押しドラッグで並び替え（スマホ） ----
  // 持ち上げた時点の各タイルの場所（スロット）を覚え、指の位置にいちばん近い
  // スロットへ入れる。横長・正方形が混ざっても破綻しないための方式。
  const startDrag = useCallback((id: HomeTileId) => {
    const rect = layoutsRef.current[id];
    if (!rect) return;
    const slots = tilesRef.current
      .map((t) => ({ id: t, rect: layoutsRef.current[t] }))
      .filter((s): s is { id: HomeTileId; rect: TileRect } => !!s.rect);
    dragRef.current = { id, startX: rect.x, startY: rect.y, visualX: rect.x, visualY: rect.y, slots };
    dragX.set(0);
    dragY.set(0);
    dragScale.set(withTiming(1.03, { duration: 150 }));
    setSettlingId(null);
    setDragId(id);
    setEditing(true);
  }, [dragScale, dragX, dragY]);

  const updateDrag = useCallback(
    (id: HomeTileId, translationX: number, translationY: number) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== id) return;
      drag.visualX = drag.startX + translationX;
      drag.visualY = drag.startY + translationY;
      const rect = layoutsRef.current[id];
      if (rect) {
        // 並び替えで自分の置き場所が動いても、見た目は指の位置に留める
        dragX.set(drag.visualX - rect.x);
        dragY.set(drag.visualY - rect.y);
      }
      const centerX = drag.visualX + (rect?.width ?? 0) / 2;
      const centerY = drag.visualY + (rect?.height ?? 0) / 2;
      let target = 0;
      let best = Infinity;
      drag.slots.forEach((slot, i) => {
        const dx = slot.rect.x + slot.rect.width / 2 - centerX;
        const dy = slot.rect.y + slot.rect.height / 2 - centerY;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          target = i;
        }
      });
      const current = tilesRef.current.indexOf(id);
      if (current >= 0 && target !== current) {
        const next = [...tilesRef.current];
        next.splice(current, 1);
        next.splice(target, 0, id);
        tilesRef.current = next;
        setTiles(next); // 保存は離したとき。ほかのタイルは layout アニメーションで寄る
      }
    },
    [dragX, dragY],
  );

  const endDrag = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    save(tilesRef.current);
    setSettlingId(drag.id);
    setDragId(null);
    dragX.set(withTiming(0, { duration: 180 }));
    dragY.set(withTiming(0, { duration: 180 }));
    dragScale.set(withTiming(1, { duration: 180 }));
    setTimeout(() => setSettlingId(null), 200);
    // save は spaceId に依存するだけなので、依存は spaceId で足りる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId, dragScale, dragX, dragY]);

  const openSettings = () => router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } });
  const isPair = space?.kind === 'pair';
  const alone = members.length <= 1;
  const hidden = hiddenHomeTiles(tiles);
  // 中身は浮いたタブバーの下まで流し、最後だけ隠れないよう空ける
  const tabInset = useTabBarInset();
  const squareWidth = (width - GAP) / 2;

  return (
    <Screen bottomInset={tabInset} scrollEnabled={!dragId}>
      <FadeInView index={0}>
        <Greeting
          name={memberName(userId)}
          members={members.map((m) => ({ id: m.user_id, name: m.profile?.display_name || '名前なし' }))}
          onPressMembers={openSettings}
        />
      </FadeInView>

      {alone && (
        <FadeInView index={1}>
          <Card style={styles.invite}>
            <IconBadge name="paper-plane-outline" size={40} />
            <View style={styles.inviteBody}>
              <AppText variant="heading">{isPair ? '相手を招待しよう' : '友達を招待しよう'}</AppText>
              <AppText variant="small" color="textSecondary">
                {isPair
                  ? '招待コードを送ると、2 人のスペースが始められます。'
                  : '招待コードを送ると、このスペースに参加してもらえます。'}
              </AppText>
            </View>
            <Button title="招待" compact onPress={openSettings} />
          </Card>
        </FadeInView>
      )}

      {/* タイル。横長は 1 行まるごと、正方形は 2 つずつ並ぶ */}
      <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 &&
          tiles.map((id, i) => {
            const lifted = dragId === id || settlingId === id;
            const tile = (
              <Animated.View
                style={[
                  lifted && dragStyle,
                  lifted && { shadowColor: theme.shadow, shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
                ]}>
                <HomeTile
                  id={id}
                  spaceId={spaceId}
                  data={data}
                  memberName={memberName}
                  editing={editing}
                  onLongPress={() => setEditing(true)}
                />
                {editing && dragId !== id && (
                  <EditControls
                    icon={TILE_ICONS[id]}
                    label={HomeTiles[id].label}
                    first={i === 0}
                    last={i === tiles.length - 1}
                    showArrows={!DRAG_ENABLED}
                    onEarlier={() => move(i, -1)}
                    onLater={() => move(i, 1)}
                    onRemove={() => remove(id)}
                  />
                )}
              </Animated.View>
            );
            return (
              <Animated.View
                key={id}
                entering={enterFade(80 + i * 35)}
                exiting={exitFade}
                layout={dragId === id ? undefined : MOVE}
                onLayout={(e) => {
                  const { x, y, width: w, height: h } = e.nativeEvent.layout;
                  layoutsRef.current[id] = { x, y, width: w, height: h };
                  const drag = dragRef.current;
                  if (drag?.id === id) {
                    dragX.set(drag.visualX - x);
                    dragY.set(drag.visualY - y);
                  }
                }}
                style={{
                  width: HomeTiles[id].size === 'wide' ? width : squareWidth,
                  zIndex: lifted ? 10 : 0,
                }}>
                {DRAG_ENABLED ? (
                  <DraggableTile id={id} onDragStart={startDrag} onDragUpdate={updateDrag} onDragEnd={endDrag}>
                    {tile}
                  </DraggableTile>
                ) : (
                  tile
                )}
              </Animated.View>
            );
          })}
        {width > 0 && tiles.length === 0 && (
          <AppText color="textSecondary" style={styles.emptyText}>
            タイルをすべて外しました。下の「追加できるタイル」から戻せます。
          </AppText>
        )}
      </View>

      {editing ? (
        <Animated.View entering={enterFade()} layout={MOVE} style={styles.editPanel}>
          {hidden.length > 0 && (
            <View style={styles.hiddenList}>
              <SectionTitle title="追加できるタイル" />
              {hidden.map((id) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={`${HomeTiles[id].label}を追加`}
                  onPress={() => add(id)}
                  style={({ pressed }) => [
                    styles.hiddenRow,
                    { borderColor: theme.border, backgroundColor: theme.surface },
                    pressed && { opacity: 0.7 },
                  ]}>
                  <Icon name={TILE_ICONS[id]} size={18} color="textSecondary" />
                  <AppText variant="label" style={styles.flex}>
                    {HomeTiles[id].label}
                  </AppText>
                  <AppText variant="small" color="textTertiary">
                    {HomeTiles[id].size === 'wide' ? '横長' : '正方形'}
                  </AppText>
                  <Icon name="add-circle-outline" size={22} color="primary" />
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.editButtons}>
            <View style={styles.flex}>
              <Button title="リセット" variant="secondary" icon="refresh-outline" onPress={() => save(DEFAULT_HOME_TILES)} />
            </View>
            <View style={styles.flex}>
              <Button title="完了" icon="checkmark" onPress={() => setEditing(false)} />
            </View>
          </View>
        </Animated.View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setEditing(true)}
          hitSlop={8}
          style={({ pressed }) => [styles.editLink, pressed && { opacity: 0.6 }]}>
          <Icon name="swap-vertical-outline" size={16} color="textSecondary" />
          <AppText variant="small" color="textSecondary">
            ホームを並び替え（タイルを長押しして動かせます）
          </AppText>
        </Pressable>
      )}
    </Screen>
  );
}

/**
 * 長押しドラッグの受け付け（スマホのみ）。
 * ジェスチャは一度だけ作り、ドラッグ中の再描画で途切れないようにする
 */
function DraggableTile({
  id,
  onDragStart,
  onDragUpdate,
  onDragEnd,
  children,
}: {
  id: HomeTileId;
  onDragStart: (id: HomeTileId) => void;
  onDragUpdate: (id: HomeTileId, translationX: number, translationY: number) => void;
  onDragEnd: () => void;
  children: React.ReactNode;
}) {
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activateAfterLongPress(350)
        .onStart(() => onDragStart(id))
        .onUpdate((e) => onDragUpdate(id, e.translationX, e.translationY))
        .onEnd(onDragEnd)
        .onFinalize(onDragEnd),
    [id, onDragStart, onDragUpdate, onDragEnd],
  );
  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}

/** いちばん上：日付・あいさつ・メンバーの顔ぶれ */
function Greeting({
  name,
  members,
  onPressMembers,
}: {
  name: string;
  members: { id: string; name: string }[];
  onPressMembers: () => void;
}) {
  const theme = useTheme();
  const now = new Date();
  const weekday = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][now.getDay()];
  const hour = now.getHours();
  const hello = hour < 5 ? 'こんばんは' : hour < 11 ? 'おはよう' : hour < 18 ? 'こんにちは' : 'こんばんは';
  const pad = (n: number) => String(n).padStart(2, '0');
  const shown = members.slice(0, 4);
  const rest = members.length - shown.length;

  return (
    <View style={styles.greeting}>
      <View style={styles.flex}>
        <AppText variant="meta" color="textSecondary">
          {now.getFullYear()}.{pad(now.getMonth() + 1)}.{pad(now.getDate())} — {weekday}
        </AppText>
        <AppText variant="display" style={styles.bigDate}>
          {now.getMonth() + 1}月{now.getDate()}日
        </AppText>
        <AppText color="textSecondary">
          {hello}、{name}さん。
        </AppText>
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`メンバー ${members.length}人。スペース設定を開く`}
        onPress={onPressMembers}
        hitSlop={6}
        style={styles.avatars}>
        {shown.map((m, i) => (
          <View
            key={m.id}
            style={[styles.avatarRing, { backgroundColor: theme.background }, i > 0 && styles.avatarOverlap]}>
            <MemberAvatar userId={m.id} name={m.name} size={30} />
          </View>
        ))}
        {rest > 0 && (
          <View style={[styles.avatarRing, styles.avatarOverlap, { backgroundColor: theme.background }]}>
            <View style={[styles.restAvatar, { backgroundColor: theme.primarySoft }]}>
              <AppText variant="meta" color="primary" style={styles.restText}>
                +{rest}
              </AppText>
            </View>
          </View>
        )}
      </PressableScale>
    </View>
  );
}

/** 並び替え中にタイルの上に出す操作（外す。矢印は Web だけ。スマホは長押しドラッグ） */
function EditControls({
  icon,
  label,
  first,
  last,
  showArrows,
  onEarlier,
  onLater,
  onRemove,
}: {
  icon: IconName;
  label: string;
  first: boolean;
  last: boolean;
  showArrows: boolean;
  onEarlier: () => void;
  onLater: () => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const pill = [styles.controlPill, { backgroundColor: theme.surface, borderColor: theme.border }, softShadow(theme.shadow)];
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.controls]}>
      {/* 中身を少し隠して、何のタイルかを真ん中に出す */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.editOutline, { borderColor: theme.primary, backgroundColor: theme.surface + 'F2' }]}>
        <Icon name={icon} size={22} color="primary" />
        <AppText variant="label" numberOfLines={1}>
          {label}
        </AppText>
      </View>
      {showArrows ? (
        <View style={pill}>
          <ControlButton icon="chevron-back" label={`${label}を前へ`} disabled={first} onPress={onEarlier} />
          <View style={[styles.controlDivider, { backgroundColor: theme.border }]} />
          <ControlButton icon="chevron-forward" label={`${label}を後ろへ`} disabled={last} onPress={onLater} />
        </View>
      ) : (
        <View />
      )}
      <View style={pill}>
        <ControlButton icon="remove" label={`${label}を外す`} onPress={onRemove} danger />
      </View>
    </View>
  );
}

function ControlButton({
  icon,
  label,
  disabled,
  danger,
  onPress,
}: {
  icon: IconName;
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.controlButton, (pressed || disabled) && { opacity: disabled ? 0.3 : 0.6 }]}>
      <Icon name={icon} size={18} color={danger ? 'danger' : 'text'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  greeting: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.three, paddingTop: Spacing.two },
  bigDate: { marginTop: 2 },
  avatars: { flexDirection: 'row', alignItems: 'center', paddingBottom: 2 },
  avatarRing: { padding: 2, borderRadius: Radius.round },
  avatarOverlap: { marginLeft: -10 },
  restAvatar: { width: 30, height: 30, borderRadius: Radius.round, alignItems: 'center', justifyContent: 'center' },
  restText: { letterSpacing: 0 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  inviteBody: { flex: 1, gap: Spacing.half },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  emptyText: { paddingVertical: Spacing.two },
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: Spacing.two },
  editOutline: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: Radius.large,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: Spacing.three,
  },
  controlPill: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.pill },
  controlButton: { width: 34, height: 32, alignItems: 'center', justifyContent: 'center' },
  controlDivider: { width: StyleSheet.hairlineWidth, height: 16 },
  editPanel: { gap: Spacing.three },
  hiddenList: { gap: Spacing.two },
  hiddenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
  },
  editButtons: { flexDirection: 'row', gap: Spacing.two },
  editLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.two },
});
