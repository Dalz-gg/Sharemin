/**
 * 思い出アルバムノートの 1 ページを描く
 * （一覧の小さな表紙・読むとき・編集するとき、すべてこの部品で描きます）
 */
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { memo, useId, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { mix, Radius, softShadow } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import {
  findLayout,
  inkColor,
  isDarkPaper,
  PAGE_RATIO,
  PageTextSizes,
  pageTextColor,
  paperColor,
  paperLineColor,
  type DecoItem,
  type FrameKey,
  type NotePage,
  type PhotoRef,
  type Rect as CellRect,
} from '@/lib/note-design';

import { ShapeSticker } from './note-shapes';
import { useDrag } from './use-drag';

/** パス → 表示用 URL */
export type PhotoUrls = Record<string, string>;

export function refUrl(ref: PhotoRef | null | undefined, urls: PhotoUrls, thumbs: boolean): string | undefined {
  if (!ref) return undefined;
  return (thumbs && ref.thumb ? urls[ref.thumb] : undefined) ?? urls[ref.path];
}

// ---------------------------------------------------------------------
// 背景
// ---------------------------------------------------------------------
const PageBackground = memo(function PageBackground({
  bg,
  width,
  height,
  photoUri,
}: {
  bg: NotePage['bg'];
  width: number;
  height: number;
  photoUri?: string;
}) {
  const gradientId = `grad${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const base = paperColor(bg.paper);
  const line = paperLineColor(bg.paper);
  const dark = isDarkPaper(bg.paper);
  const W = width;
  const H = height;
  const thin = Math.max(0.5, W / 600);

  if (bg.kind === 'photo') {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: base }]}>
        {photoUri && <Image source={{ uri: photoUri }} contentFit="cover" style={StyleSheet.absoluteFill} />}
      </View>
    );
  }

  let pattern: ReactNode = null;
  switch (bg.kind) {
    case 'lined': {
      const step = W * 0.075;
      const count = Math.floor((H - step) / step);
      pattern = (
        <>
          {Array.from({ length: count }, (_, i) => (
            <Line key={i} x1={0} x2={W} y1={step * (i + 1.2)} y2={step * (i + 1.2)} stroke={line} strokeWidth={thin} />
          ))}
          <Line x1={W * 0.1} x2={W * 0.1} y1={0} y2={H} stroke={mix(base, '#D46A6A', 0.45)} strokeWidth={thin} />
        </>
      );
      break;
    }
    case 'grid': {
      const step = W / 24;
      pattern = (
        <>
          {Array.from({ length: Math.ceil(W / step) }, (_, i) => (
            <Line key={`v${i}`} x1={step * i} x2={step * i} y1={0} y2={H} stroke={line} strokeWidth={i % 4 === 0 ? thin * 1.4 : thin * 0.6} />
          ))}
          {Array.from({ length: Math.ceil(H / step) }, (_, i) => (
            <Line key={`h${i}`} x1={0} x2={W} y1={step * i} y2={step * i} stroke={line} strokeWidth={i % 4 === 0 ? thin * 1.4 : thin * 0.6} />
          ))}
        </>
      );
      break;
    }
    case 'dots': {
      const step = W / 20;
      const r = Math.max(0.6, W * 0.0035);
      const cols = Math.floor(W / step);
      const rows = Math.floor(H / step);
      pattern = Array.from({ length: cols * rows }, (_, i) => (
        <Circle key={i} cx={step * ((i % cols) + 0.5)} cy={step * (Math.floor(i / cols) + 0.5)} r={r} fill={line} />
      ));
      break;
    }
    case 'manuscript': {
      const red = mix(base, '#C0503C', dark ? 0.35 : 0.45);
      const cell = W * 0.056;
      const colGap = W * 0.012;
      const cols = 14;
      const rows = 18;
      const left = (W - (cell * cols + colGap * (cols - 1))) / 2;
      const top = (H - cell * rows) / 2;
      pattern = (
        <>
          <Rect x={left - W * 0.015} y={top - W * 0.015} width={W - 2 * left + W * 0.03} height={cell * rows + W * 0.03} fill="none" stroke={red} strokeWidth={thin * 1.5} />
          {Array.from({ length: cols }, (_, c) =>
            Array.from({ length: rows }, (_, r) => (
              <Rect key={`${c}-${r}`} x={left + c * (cell + colGap)} y={top + r * cell} width={cell} height={cell} fill="none" stroke={red} strokeWidth={thin * 0.7} />
            )),
          )}
        </>
      );
      break;
    }
    case 'stripe': {
      const step = W / 14;
      const tint = dark ? mix(base, '#FFFFFF', 0.08) : mix(base, line, 0.25);
      pattern = Array.from({ length: 14 }, (_, i) =>
        i % 2 === 0 ? <Rect key={i} x={i * step} y={0} width={step} height={H} fill={tint} /> : null,
      );
      break;
    }
    case 'check': {
      const step = W / 12;
      const band = dark ? '#FFFFFF' : line;
      pattern = (
        <>
          {Array.from({ length: 12 }, (_, i) => (
            <Rect key={`v${i}`} x={i * step} y={0} width={step / 2} height={H} fill={band} opacity={0.16} />
          ))}
          {Array.from({ length: Math.ceil(H / step) }, (_, i) => (
            <Rect key={`h${i}`} x={0} y={i * step} width={W} height={step / 2} fill={band} opacity={0.16} />
          ))}
        </>
      );
      break;
    }
    case 'polka': {
      const step = W / 8;
      const r = W * 0.017;
      const tint = dark ? mix(base, '#FFFFFF', 0.18) : mix(base, '#FFFFFF', 0.75);
      const rows = Math.ceil(H / (step / 2)) + 1;
      pattern = Array.from({ length: rows }, (_, row) =>
        Array.from({ length: 9 }, (_, col) => (
          <Circle key={`${row}-${col}`} cx={col * step + (row % 2 ? step / 2 : 0)} cy={(row * step) / 2} r={r} fill={tint} />
        )),
      );
      break;
    }
    case 'diagonal': {
      const step = W / 16;
      const count = Math.ceil((W + H) / step);
      pattern = Array.from({ length: count }, (_, i) => (
        <Line key={i} x1={i * step - H} y1={H} x2={i * step} y2={0} stroke={line} strokeWidth={thin} opacity={0.7} />
      ));
      break;
    }
    case 'border': {
      const a = W * 0.025;
      const b = W * 0.04;
      pattern = (
        <>
          <Rect x={a} y={a} width={W - 2 * a} height={H - 2 * a} fill="none" stroke={line} strokeWidth={thin * 2.2} />
          <Rect x={b} y={b} width={W - 2 * b} height={H - 2 * b} fill="none" stroke={line} strokeWidth={thin * 0.8} />
          {[
            [a, a],
            [W - a, a],
            [W - a, H - a],
            [a, H - a],
          ].map(([x, y], i) => (
            <Polygon key={i} points={`${x},${y - b * 0.5} ${x + b * 0.5},${y} ${x},${y + b * 0.5} ${x - b * 0.5},${y}`} fill={line} />
          ))}
        </>
      );
      break;
    }
    case 'gradient':
      pattern = (
        <>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={mix(base, dark ? '#000000' : '#FFFFFF', 0.45)} />
              <Stop offset="1" stopColor={mix(base, dark ? '#6C7BB8' : '#D9866E', 0.35)} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={W} height={H} fill={`url(#${gradientId})`} />
        </>
      );
      break;
    default:
      pattern = null;
  }

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: base }]} pointerEvents="none">
      {pattern && (
        <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
          {pattern}
        </Svg>
      )}
    </View>
  );
});

// ---------------------------------------------------------------------
// 写真の枠
// ---------------------------------------------------------------------
type FrameLook = { pad: number; padBottom?: number; bg?: string; radius?: number; inner?: number; shadow?: boolean; border?: ViewStyle };

function frameLook(frame: FrameKey, W: number, cellW: number, cellH: number): FrameLook {
  switch (frame) {
    case 'rounded':
      return { pad: 0, radius: W * 0.035, inner: W * 0.035 };
    case 'circle':
      return { pad: 0, radius: Math.max(cellW, cellH), inner: Math.max(cellW, cellH) };
    case 'white':
      return { pad: W * 0.012, bg: '#FFFFFF', shadow: true };
    case 'polaroid':
      return { pad: W * 0.02, padBottom: W * 0.07, bg: '#FFFFFF', shadow: true };
    case 'shadow':
      return { pad: 0, shadow: true };
    case 'sticker':
      return { pad: W * 0.012, bg: '#FFFFFF', radius: W * 0.03, inner: W * 0.02, shadow: true };
    case 'stamp':
      return { pad: W * 0.016, bg: '#FFFFFF', border: { borderWidth: Math.max(1, W * 0.004), borderStyle: 'dashed', borderColor: '#B8B0A2' } };
    case 'film':
      return { pad: W * 0.014, bg: '#202024' };
    case 'line':
      return { pad: W * 0.008, border: { borderWidth: Math.max(1, W * 0.003), borderColor: '#3C3A3B' } };
    default:
      return { pad: 0 };
  }
}

function PhotoCell({
  rect,
  index,
  W,
  H,
  frame,
  uri,
  showEmpty,
  selected,
  selectColor,
  onPress,
}: {
  rect: CellRect;
  index: number;
  W: number;
  H: number;
  frame: FrameKey;
  uri?: string;
  showEmpty: boolean;
  selected: boolean;
  selectColor: string;
  onPress?: () => void;
}) {
  const fonts = useFontNames();
  const width = rect.w * W;
  const height = rect.h * H;
  const look = frameLook(frame, W, width, height);
  if (!uri && !showEmpty) return null;

  const outer: ViewStyle = {
    position: 'absolute',
    left: rect.x * W,
    top: rect.y * H,
    width,
    height,
    padding: look.pad,
    paddingBottom: look.padBottom ?? look.pad,
    backgroundColor: look.bg,
    borderRadius: look.radius,
    transform: rect.r ? [{ rotate: `${rect.r}deg` }] : undefined,
    ...(look.shadow ? { boxShadow: `0px ${W * 0.006}px ${W * 0.016}px rgba(40, 30, 20, 0.22)` } : null),
    ...look.border,
  };

  const content = uri ? (
    <Image source={{ uri }} contentFit="cover" style={[styles.flex, { borderRadius: look.inner }]} transition={150} />
  ) : (
    <View style={[styles.flex, styles.empty, { borderRadius: look.inner, borderWidth: Math.max(1, W * 0.003) }]}>
      <Ionicons name="image-outline" size={Math.min(width, height) * 0.3} color="rgba(90, 100, 120, 0.55)" />
      {onPress && width > 40 && (
        <Text style={[styles.emptyNumber, { fontSize: Math.max(9, W * 0.026), fontFamily: fonts.bold }]}>{index + 1}</Text>
      )}
    </View>
  );

  const tapeW = Math.min(width * 0.5, W * 0.2);
  const decorations =
    frame === 'tape' ? (
      <>
        <View pointerEvents="none" style={[styles.abs, { left: -tapeW * 0.3, top: -tapeW * 0.08, transform: [{ rotate: '-35deg' }] }]}>
          <ShapeSticker shape="tape-plain" color="#D9C27A" width={tapeW} />
        </View>
        <View pointerEvents="none" style={[styles.abs, { right: -tapeW * 0.3, top: -tapeW * 0.08, transform: [{ rotate: '35deg' }] }]}>
          <ShapeSticker shape="tape-plain" color="#D9C27A" width={tapeW} />
        </View>
      </>
    ) : frame === 'corners' ? (
      <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}>
        {(() => {
          const c = Math.min(width, height) * 0.16;
          const fill = '#3C3A3B';
          return [
            `0,0 ${c},0 0,${c}`,
            `${width},0 ${width - c},0 ${width},${c}`,
            `${width},${height} ${width - c},${height} ${width},${height - c}`,
            `0,${height} ${c},${height} 0,${height - c}`,
          ].map((points, i) => <Polygon key={i} points={points} fill={fill} />);
        })()}
      </Svg>
    ) : null;

  const selectedRing = selected ? (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.selectedRing, { borderColor: selectColor, margin: -3, borderRadius: look.radius }]} />
  ) : null;

  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`写真 ${index + 1}`} onPress={onPress} style={outer}>
        {content}
        {decorations}
        {selectedRing}
      </Pressable>
    );
  }
  return (
    <View style={outer}>
      {content}
      {decorations}
    </View>
  );
}

// ---------------------------------------------------------------------
// 飾り（シール・文字）
// ---------------------------------------------------------------------
function readable(color: string): string {
  // 明るい色の上の文字は濃く、それ以外は白
  const n = parseInt(color.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 186 ? '#3C3A3B' : '#FFFFFF';
}

function TextDeco({ item, W, paper }: { item: DecoItem; W: number; paper: string }) {
  const fonts = useFontNames();
  const color = inkColor(item.color);
  const fontSize = Math.max(1.5, item.s * W);
  const value = item.text?.trim() ? item.text : '…';
  const base = { fontFamily: fonts.regular, fontSize, lineHeight: fontSize * 1.35, textAlign: 'center' as const };
  const bold = { ...base, fontFamily: fonts.bold };
  const pad = fontSize * 0.45;
  switch (item.key) {
    case 'bold':
      return <Text style={[bold, { color }]}>{value}</Text>;
    case 'marker':
      return (
        <View>
          <View style={[styles.marker, { backgroundColor: color, height: fontSize * 0.55, bottom: fontSize * 0.05 }]} />
          <Text style={[bold, { color: '#3C3A3B' }]}>{value}</Text>
        </View>
      );
    case 'underline':
      return (
        <View style={{ borderBottomWidth: Math.max(1, fontSize * 0.12), borderColor: color, paddingBottom: fontSize * 0.08 }}>
          <Text style={[bold, { color }]}>{value}</Text>
        </View>
      );
    case 'label':
      return (
        <View style={{ backgroundColor: color, borderRadius: fontSize, paddingHorizontal: pad * 1.6, paddingVertical: pad * 0.4 }}>
          <Text style={[bold, { color: readable(color) }]}>{value}</Text>
        </View>
      );
    case 'box':
      return (
        <View style={{ borderWidth: Math.max(1, fontSize * 0.08), borderColor: color, backgroundColor: 'rgba(255,255,255,0.75)', paddingHorizontal: pad * 1.4, paddingVertical: pad * 0.6, borderRadius: fontSize * 0.2 }}>
          <Text style={[base, { color }]}>{value}</Text>
        </View>
      );
    case 'bubble':
      return (
        <View>
          <View style={{ backgroundColor: '#FFFFFF', borderWidth: Math.max(1, fontSize * 0.08), borderColor: color, borderRadius: fontSize * 0.9, paddingHorizontal: pad * 1.6, paddingVertical: pad * 0.7 }}>
            <Text style={[bold, { color }]}>{value}</Text>
          </View>
          <View
            style={{
              position: 'absolute',
              left: fontSize * 0.9,
              bottom: -fontSize * 0.32,
              width: fontSize * 0.6,
              height: fontSize * 0.6,
              backgroundColor: '#FFFFFF',
              borderRightWidth: Math.max(1, fontSize * 0.08),
              borderBottomWidth: Math.max(1, fontSize * 0.08),
              borderColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );
    case 'banner': {
      const h = fontSize * 1.9;
      const notch = fontSize * 0.8;
      const dark = mix(color, '#000000', 0.18);
      return (
        <View style={styles.row}>
          <Svg width={notch} height={h}>
            <Polygon points={`0,${h * 0.15} ${notch},${h * 0.15} ${notch},${h} 0,${h} ${notch * 0.45},${h * 0.575}`} fill={dark} />
          </Svg>
          <View style={{ backgroundColor: color, height: h * 0.85, justifyContent: 'center', paddingHorizontal: pad * 1.2 }}>
            <Text style={[bold, { color: readable(color) }]}>{value}</Text>
          </View>
          <Svg width={notch} height={h}>
            <Polygon points={`0,${h * 0.15} ${notch},${h * 0.15} ${notch * 0.55},${h * 0.575} ${notch},${h} 0,${h}`} fill={dark} />
          </Svg>
        </View>
      );
    }
    case 'stamp':
      return (
        <View
          style={{
            minWidth: fontSize * 3.4,
            minHeight: fontSize * 3.4,
            borderRadius: fontSize * 3,
            borderWidth: Math.max(1, fontSize * 0.12),
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
            padding: pad,
            opacity: 0.88,
          }}>
          <View style={{ borderTopWidth: Math.max(1, fontSize * 0.05), borderBottomWidth: Math.max(1, fontSize * 0.05), borderColor: color, paddingHorizontal: pad * 0.4 }}>
            <Text style={[bold, { color, letterSpacing: fontSize * 0.08 }]}>{value}</Text>
          </View>
        </View>
      );
    case 'ticket':
      return (
        <View style={{ backgroundColor: color, paddingHorizontal: pad * 2, paddingVertical: pad * 0.8, borderRadius: fontSize * 0.15 }}>
          <View style={[styles.ticketNotch, { left: -fontSize * 0.35, width: fontSize * 0.7, height: fontSize * 0.7, borderRadius: fontSize, backgroundColor: paper, top: '50%', marginTop: -fontSize * 0.35 }]} />
          <View style={[styles.ticketNotch, { right: -fontSize * 0.35, width: fontSize * 0.7, height: fontSize * 0.7, borderRadius: fontSize, backgroundColor: paper, top: '50%', marginTop: -fontSize * 0.35 }]} />
          <View style={{ borderWidth: Math.max(1, fontSize * 0.06), borderStyle: 'dashed', borderColor: readable(color), paddingHorizontal: pad, paddingVertical: pad * 0.2 }}>
            <Text style={[bold, { color: readable(color), letterSpacing: fontSize * 0.1 }]}>{value}</Text>
          </View>
        </View>
      );
    case 'date':
      return (
        <View style={{ borderTopWidth: Math.max(1, fontSize * 0.06), borderBottomWidth: Math.max(1, fontSize * 0.06), borderColor: color, paddingVertical: fontSize * 0.1 }}>
          <Text style={[base, { color, letterSpacing: fontSize * 0.15 }]}>{value}</Text>
        </View>
      );
    case 'outline':
      return (
        <Text
          style={[
            bold,
            {
              color,
              textShadowColor: readable(color) === '#FFFFFF' ? '#FFFFFF' : '#3C3A3B',
              textShadowRadius: fontSize * 0.12,
              textShadowOffset: { width: 0, height: 0 },
            },
          ]}>
          {value}
        </Text>
      );
    default:
      return <Text style={[base, { color }]}>{value}</Text>;
  }
}

function DecoBody({ item, W, paper }: { item: DecoItem; W: number; paper: string }) {
  const color = inkColor(item.color);
  const size = item.s * W;
  if (item.type === 'text') return <TextDeco item={item} W={W} paper={paper} />;
  if (item.type === 'shape') return <ShapeSticker shape={item.key} color={color} width={size} />;
  if (item.badge) {
    return (
      <View style={[styles.badge, { width: size, height: size, borderRadius: size / 2, backgroundColor: mix(color, '#FFFFFF', 0.78) }]}>
        <Ionicons name={item.key as never} size={size * 0.58} color={color} />
      </View>
    );
  }
  return <Ionicons name={item.key as never} size={size} color={color} />;
}

type DragHandlers = {
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  /** 指を置いた・離した（置いている間は画面をスクロールさせない） */
  onDragState: (dragging: boolean) => void;
};

/** Web で、指で動かすときにブラウザがスクロールしないようにする */
const noBrowserGesture = (Platform.OS === 'web' ? { touchAction: 'none', userSelect: 'none' } : {}) as ViewStyle;

/** 飾り 1 つ。編集中はドラッグで動かせる */
function DecoView({
  item,
  W,
  H,
  paper,
  selected,
  selectColor,
  handlers,
}: {
  item: DecoItem;
  W: number;
  H: number;
  paper: string;
  selected: boolean;
  selectColor: string;
  handlers?: DragHandlers;
}) {
  const [offset, setOffset] = useState<{ dx: number; dy: number } | null>(null);
  const drag = useDrag({
    enabled: Boolean(handlers),
    onStart: () => {
      handlers?.onDragState(true);
      handlers?.onSelect(item.id);
      setOffset({ dx: 0, dy: 0 });
    },
    onMove: (dx, dy) => setOffset({ dx, dy }),
    onEnd: (dx, dy, cancelled) => {
      handlers?.onDragState(false);
      setOffset(null);
      if (!cancelled && Math.abs(dx) + Math.abs(dy) > 3) {
        const clamp = (v: number) => Math.min(1.05, Math.max(-0.05, v));
        handlers?.onMove(item.id, clamp(item.x + dx / W), clamp(item.y + dy / H));
      }
    },
  });

  // 中心を (x, y) に置くため、ページ幅の大きさの箱の真ん中に置く
  const box = W * 1.2;
  const left = item.x * W - box / 2 + (offset?.dx ?? 0);
  const top = item.y * H - box / 2 + (offset?.dy ?? 0);
  return (
    <View
      pointerEvents="box-none"
      style={[styles.decoBox, { left, top, width: box, height: box, transform: [{ rotate: `${item.r}deg` }] }]}>
      <View
        {...drag}
        // 指を置いた瞬間に、画面のスクロールを止める（動かし始めてからでは間に合わないため）
        onTouchStart={handlers ? () => handlers.onDragState(true) : undefined}
        onTouchEnd={handlers ? () => handlers.onDragState(false) : undefined}
        onTouchCancel={handlers ? () => handlers.onDragState(false) : undefined}
        style={[
          handlers && noBrowserGesture,
          { maxWidth: W * 0.9 },
          selected && [styles.selectedDeco, { borderColor: selectColor }],
        ]}>
        <DecoBody item={item} W={W} paper={paper} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------
// ページ全体
// ---------------------------------------------------------------------
export type PageEditorProps = {
  selectedItem: string | null;
  selectedCell: number | null;
  textSelected: boolean;
  selectColor: string;
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, x: number, y: number) => void;
  onPressCell: (index: number) => void;
  onPressText: () => void;
  onDragState: (dragging: boolean) => void;
};

export function NotePageView({
  page,
  width,
  urls,
  thumbs = false,
  showEmpty = true,
  editor,
  radius = Radius.small,
  shadow = false,
}: {
  page: NotePage;
  width: number;
  urls: PhotoUrls;
  /** 小さく描くとき（一覧など）は小さい写真を使う */
  thumbs?: boolean;
  /** 写真が入っていない枠も描くか */
  showEmpty?: boolean;
  editor?: PageEditorProps;
  /** ページの角の丸み（一覧の表紙は Radius.large、ほかは Radius.small） */
  radius?: number;
  /** やわらかい影を付けるか（一覧の表紙） */
  shadow?: boolean;
}) {
  const theme = useTheme();
  const fonts = useFontNames();
  const W = width;
  const H = width * PAGE_RATIO;
  const layout = findLayout(page.layout);
  const paper = paperColor(page.bg.paper);
  const textStyle = PageTextSizes[page.textSize];
  const fontSize = Math.max(1.5, textStyle.size * W);
  const selectColor = editor?.selectColor ?? '#3B6FE0';
  const handlers: DragHandlers | undefined = editor
    ? { onSelect: editor.onSelectItem, onMove: editor.onMoveItem, onDragState: editor.onDragState }
    : undefined;

  const body = (
    <>
      <PageBackground bg={page.bg} width={W} height={H} photoUri={refUrl(page.bg.photo, urls, thumbs)} />
      {editor && (
        // 何もないところをタップしたら、選ぶのをやめる（飾りの下に置くので、飾りの操作とはぶつからない）
        <Pressable accessibilityLabel="ページ" onPress={() => editor.onSelectItem(null)} style={StyleSheet.absoluteFill} />
      )}

      {layout?.text && (page.text.trim() !== '' || editor) && (
        <Pressable
          disabled={!editor}
          onPress={editor?.onPressText}
          style={[
            styles.abs,
            {
              left: layout.text.x * W,
              top: layout.text.y * H,
              width: layout.text.w * W,
              height: layout.text.h * H,
              justifyContent: layout.count === 0 && page.layout === '0-card' ? 'center' : 'flex-start',
            },
            editor?.textSelected && [styles.selectedDeco, { borderColor: selectColor }],
            editor && !page.text.trim() && styles.textPlaceholder,
          ]}>
          <Text
            style={{
              fontFamily: fonts.regular,
              fontSize,
              lineHeight: fontSize * 1.65,
              color: page.text.trim() ? pageTextColor(page) : 'rgba(110, 110, 120, 0.7)',
              textAlign: page.textAlign,
            }}
            numberOfLines={Math.max(1, Math.floor((layout.text.h * H) / (fontSize * 1.65)))}>
            {page.text.trim() ? page.text : editor ? 'ここをタップして文字を書く' : ''}
          </Text>
        </Pressable>
      )}

      {layout?.cells.map((rect, index) => (
        <PhotoCell
          key={index}
          rect={rect}
          index={index}
          W={W}
          H={H}
          frame={page.frame}
          uri={refUrl(page.photos[index], urls, thumbs)}
          showEmpty={showEmpty}
          selected={editor?.selectedCell === index}
          selectColor={selectColor}
          onPress={editor ? () => editor.onPressCell(index) : undefined}
        />
      ))}

      {page.items.map((item) => (
        <DecoView
          key={item.id}
          item={item}
          W={W}
          H={H}
          paper={paper}
          selected={editor?.selectedItem === item.id}
          selectColor={selectColor}
          handlers={handlers}
        />
      ))}
    </>
  );

  const frameStyle = [
    styles.page,
    { width: W, height: H, backgroundColor: paper, borderColor: theme.border, borderRadius: radius, borderCurve: 'continuous' as const },
    shadow && softShadow(theme.shadow),
  ];

  return <View style={frameStyle}>{body}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  abs: { position: 'absolute' },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  page: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderColor: 'rgba(110, 120, 140, 0.45)',
    borderStyle: 'dashed',
  },
  emptyNumber: { position: 'absolute', top: 4, left: 6, color: 'rgba(90, 100, 120, 0.75)' },
  selectedRing: { borderWidth: 2, borderStyle: 'solid' },
  selectedDeco: { borderWidth: 1.5, borderStyle: 'dashed' },
  textPlaceholder: { borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(110, 120, 140, 0.45)', padding: 4 },
  decoBox: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  marker: { position: 'absolute', left: -2, right: -2, opacity: 0.45, borderRadius: 2 },
  badge: { alignItems: 'center', justifyContent: 'center' },
  ticketNotch: { position: 'absolute', zIndex: 1 },
});
