/**
 * 思い出アルバムノートのデザイン部品
 *
 * ノートは何枚かの「ページ」でできています。ページごとに
 *   ・背景（白紙・罫線・方眼・ドット・ストライプ・写真 など）と紙の色
 *   ・写真の枚数（0〜12 枚）と、枚数ごとの配置の型
 *   ・写真のふち（ポラロイド・マスキングテープ留め など）
 *   ・シール・マスキングテープ・文字などの飾り
 * を選べます。位置や大きさは、ページの幅・高さを 1 としたときの割合で保存するので、
 * スマホでもパソコンでも同じ見た目になります。
 *
 * ここにある色は「紙」や「インク」の色で、ユーザーが作る作品の一部です。
 * アプリの画面の色（useTheme）とは別に、ここでまとめて決めています。
 */
import type { IconName } from '@/components/ui';
import { mix } from '@/constants/theme';

/** ページの縦横比（高さ ÷ 幅）。3:4 の縦長 */
export const PAGE_RATIO = 4 / 3;
export const MAX_PAGES = 30;
export const MAX_PHOTOS_PER_PAGE = 12;
export const MAX_ITEMS_PER_PAGE = 60;
export const PAGE_TEXT_MAX = 2000;
export const ITEM_TEXT_MAX = 80;

// ---------------------------------------------------------------------
// 紙の色・インクの色
// ---------------------------------------------------------------------
export const Papers = {
  white: { label: '白', color: '#FFFFFF' },
  cream: { label: 'クリーム', color: '#FBF6EA' },
  kraft: { label: 'クラフト', color: '#E6D3B3' },
  pink: { label: 'ピンク', color: '#F9E3E6' },
  peach: { label: 'ピーチ', color: '#FBE4D5' },
  lemon: { label: 'レモン', color: '#FAF2CC' },
  mint: { label: 'ミント', color: '#DDF0E4' },
  sage: { label: 'セージ', color: '#D8E3D1' },
  sky: { label: 'スカイ', color: '#DCEAF7' },
  lavender: { label: 'ラベンダー', color: '#E8E1F5' },
  gray: { label: 'グレー', color: '#ECECEE' },
  navy: { label: 'ネイビー', color: '#2E3A56', dark: true },
  chalk: { label: '黒板', color: '#30493F', dark: true },
  black: { label: 'ブラック', color: '#26262B', dark: true },
} as const satisfies Record<string, { label: string; color: string; dark?: boolean }>;

export type PaperKey = keyof typeof Papers;
export const PaperOrder = Object.keys(Papers) as PaperKey[];

export const Inks = {
  ink: { label: 'すみ', color: '#3C3A3B' },
  brown: { label: 'ブラウン', color: '#8A6A4F' },
  rose: { label: 'ローズ', color: '#D4788E' },
  coral: { label: 'コーラル', color: '#E1886E' },
  orange: { label: 'オレンジ', color: '#E3A048' },
  mustard: { label: 'マスタード', color: '#CFAA3E' },
  olive: { label: 'オリーブ', color: '#8FA05A' },
  green: { label: 'グリーン', color: '#5E9E78' },
  teal: { label: 'ティール', color: '#4C9A9A' },
  blue: { label: 'ブルー', color: '#5D86C8' },
  navy: { label: 'ネイビー', color: '#3E4F7A' },
  purple: { label: 'パープル', color: '#9480C4' },
  gray: { label: 'グレー', color: '#9AA0A8' },
  white: { label: 'ホワイト', color: '#FFFFFF' },
} as const satisfies Record<string, { label: string; color: string }>;

export type InkKey = keyof typeof Inks;
export const InkOrder = Object.keys(Inks) as InkKey[];

export function paperColor(key: string | undefined): string {
  return (Papers as Record<string, { color: string }>)[key ?? '']?.color ?? Papers.white.color;
}

export function isDarkPaper(key: string | undefined): boolean {
  return Boolean((Papers as Record<string, { dark?: boolean }>)[key ?? '']?.dark);
}

export function inkColor(key: string | undefined): string {
  return (Inks as Record<string, { color: string }>)[key ?? '']?.color ?? Inks.ink.color;
}

/** 紙の上に引く線（罫線・方眼など）の色 */
export function paperLineColor(key: string | undefined): string {
  const base = paperColor(key);
  return isDarkPaper(key) ? mix(base, '#FFFFFF', 0.22) : mix(base, '#5A6E8C', 0.2);
}

// ---------------------------------------------------------------------
// 背景
// ---------------------------------------------------------------------
export const Backgrounds = {
  plain: { label: '無地', icon: 'square-outline' },
  lined: { label: '罫線', icon: 'reorder-four-outline' },
  grid: { label: '方眼', icon: 'grid-outline' },
  dots: { label: 'ドット', icon: 'ellipsis-horizontal-outline' },
  manuscript: { label: '原稿用紙', icon: 'apps-outline' },
  stripe: { label: 'ストライプ', icon: 'pause-outline' },
  check: { label: 'チェック', icon: 'keypad-outline' },
  polka: { label: '水玉', icon: 'radio-button-off-outline' },
  diagonal: { label: 'ななめ線', icon: 'trending-up-outline' },
  border: { label: 'ふちどり', icon: 'scan-outline' },
  gradient: { label: 'グラデ', icon: 'contrast-outline' },
  photo: { label: '写真', icon: 'image-outline' },
} as const satisfies Record<string, { label: string; icon: IconName }>;

export type BackgroundKind = keyof typeof Backgrounds;
export const BackgroundOrder = Object.keys(Backgrounds) as BackgroundKind[];

// ---------------------------------------------------------------------
// 写真のふち
// ---------------------------------------------------------------------
export const Frames = {
  none: { label: 'そのまま' },
  rounded: { label: '角丸' },
  circle: { label: 'まる' },
  white: { label: '白ふち' },
  polaroid: { label: 'ポラロイド' },
  shadow: { label: 'かげ' },
  sticker: { label: 'シール風' },
  tape: { label: 'テープ留め' },
  corners: { label: 'コーナー' },
  stamp: { label: '切手風' },
  film: { label: 'フィルム' },
  line: { label: '線わく' },
} as const satisfies Record<string, { label: string }>;

export type FrameKey = keyof typeof Frames;
export const FrameOrder = Object.keys(Frames) as FrameKey[];

// ---------------------------------------------------------------------
// ページのデータ
// ---------------------------------------------------------------------
export type PhotoRef = { path: string; thumb?: string; w?: number; h?: number };

export type DecoItem = {
  id: string;
  /** icon：アイコンのシール、shape：テープや形、text：文字 */
  type: 'icon' | 'shape' | 'text';
  /** icon なら Ionicons の名前、shape なら形の名前、text なら文字のスタイル */
  key: string;
  /** 中心の位置（ページの幅・高さに対する割合） */
  x: number;
  y: number;
  /** 大きさ（icon・shape は幅、text は文字の大きさ。ページの幅に対する割合） */
  s: number;
  /** 回転（度） */
  r: number;
  color: InkKey;
  text?: string;
  /** アイコンを丸いバッジにするか */
  badge?: boolean;
  /** デザインのテンプレートで置かれたもの（テンプレートを変えると入れ替わる） */
  t?: boolean;
};

export type TextSize = 's' | 'm' | 'l';
export type TextAlign = 'left' | 'center';

export type NotePage = {
  id: string;
  bg: { kind: BackgroundKind; paper: PaperKey; photo?: PhotoRef; ink?: InkKey };
  layout: string;
  frame: FrameKey;
  photos: (PhotoRef | null)[];
  text: string;
  textSize: TextSize;
  textAlign: TextAlign;
  textColor?: InkKey;
  items: DecoItem[];
  template?: string;
};

export type NoteContent = { v: 1; pages: NotePage[] };

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** 新しいページ（写真 1 枚・下に文字の欄） */
export function blankPage(overrides: Partial<NotePage> = {}): NotePage {
  return {
    id: newId(),
    bg: { kind: 'plain', paper: 'cream' },
    layout: '1-text-b-1',
    frame: 'white',
    photos: [null],
    text: '',
    textSize: 'm',
    textAlign: 'left',
    items: [],
    ...overrides,
  };
}

/** 文字だけのページ（前からあるノートの本文を入れるとき） */
export function textPage(text: string): NotePage {
  return blankPage({ bg: { kind: 'lined', paper: 'white' }, layout: '0-text', photos: [], text, frame: 'none' });
}

// --- 保存されたデータを安全に読み込む（壊れていても画面が落ちないように） ---
function num(value: unknown, fallback: number, min = -10, max = 10): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function photoRef(value: unknown): PhotoRef | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (typeof v.path !== 'string' || !v.path) return null;
  return {
    path: v.path,
    thumb: typeof v.thumb === 'string' ? v.thumb : undefined,
    w: typeof v.w === 'number' ? v.w : undefined,
    h: typeof v.h === 'number' ? v.h : undefined,
  };
}

function oneOf<T extends string>(value: unknown, keys: readonly T[], fallback: T): T {
  return typeof value === 'string' && (keys as readonly string[]).includes(value) ? (value as T) : fallback;
}

function readItem(value: unknown): DecoItem | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const type = oneOf(v.type, ['icon', 'shape', 'text'] as const, 'icon');
  if (typeof v.key !== 'string') return null;
  return {
    id: typeof v.id === 'string' ? v.id : newId(),
    type,
    key: v.key,
    x: num(v.x, 0.5, -0.2, 1.2),
    y: num(v.y, 0.5, -0.2, 1.2),
    s: num(v.s, 0.2, 0.02, 1.5),
    r: num(v.r, 0, -360, 360),
    color: oneOf(v.color, InkOrder, 'ink'),
    text: typeof v.text === 'string' ? v.text.slice(0, ITEM_TEXT_MAX) : undefined,
    badge: v.badge === true ? true : undefined,
    t: v.t === true ? true : undefined,
  };
}

function readPage(value: unknown): NotePage | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const bg = (v.bg ?? {}) as Record<string, unknown>;
  const layout = typeof v.layout === 'string' && findLayout(v.layout) ? v.layout : '1-text-b-1';
  const count = findLayout(layout)?.count ?? 1;
  const photos = Array.isArray(v.photos) ? v.photos.map(photoRef) : [];
  return {
    id: typeof v.id === 'string' ? v.id : newId(),
    bg: {
      kind: oneOf(bg.kind, BackgroundOrder, 'plain'),
      paper: oneOf(bg.paper, PaperOrder, 'white'),
      photo: photoRef(bg.photo) ?? undefined,
      ink: bg.ink === undefined ? undefined : oneOf(bg.ink, InkOrder, 'ink'),
    },
    layout,
    frame: oneOf(v.frame, FrameOrder, 'none'),
    photos: Array.from({ length: count }, (_, i) => photos[i] ?? null),
    text: typeof v.text === 'string' ? v.text.slice(0, PAGE_TEXT_MAX) : '',
    textSize: oneOf(v.textSize, ['s', 'm', 'l'] as const, 'm'),
    textAlign: oneOf(v.textAlign, ['left', 'center'] as const, 'left'),
    textColor: v.textColor === undefined ? undefined : oneOf(v.textColor, InkOrder, 'ink'),
    items: Array.isArray(v.items)
      ? v.items.map(readItem).filter((item): item is DecoItem => item !== null).slice(0, MAX_ITEMS_PER_PAGE)
      : [],
    template: typeof v.template === 'string' ? v.template : undefined,
  };
}

/** documents.content からページを読み出す */
export function readNoteContent(content: unknown): NotePage[] {
  if (!content || typeof content !== 'object') return [];
  const pages = (content as Record<string, unknown>).pages;
  if (!Array.isArray(pages)) return [];
  return pages.map(readPage).filter((p): p is NotePage => p !== null).slice(0, MAX_PAGES);
}

export function toNoteContent(pages: NotePage[]): NoteContent {
  return { v: 1, pages };
}

/** ページで使っている写真のパス（背景も含む） */
export function pagePhotoPaths(page: NotePage, thumbs = false): string[] {
  const refs = [...page.photos, page.bg.kind === 'photo' ? page.bg.photo : undefined];
  return refs
    .filter((ref): ref is PhotoRef => Boolean(ref))
    .map((ref) => (thumbs && ref.thumb ? ref.thumb : ref.path));
}

/** ページの文字の色（指定がなければ、紙の色に合わせて決める） */
export function pageTextColor(page: NotePage): string {
  if (page.textColor) return inkColor(page.textColor);
  return isDarkPaper(page.bg.paper) && page.bg.kind !== 'photo' ? '#F4F1EA' : Inks.ink.color;
}

// ---------------------------------------------------------------------
// 写真の配置の型
// 位置は x・w がページの幅、y・h がページの高さに対する割合です
// ---------------------------------------------------------------------
export type Rect = { x: number; y: number; w: number; h: number; r?: number };
export type PhotoLayout = { id: string; count: number; label: string; cells: Rect[]; text?: Rect };

/** 縦の割合 = 横の割合 × この値（ページが縦長なので） */
const HW = 1 / PAGE_RATIO;
const GAP = 0.022;

const AREA: Rect = { x: 0.06, y: 0.045, w: 0.88, h: 0.91 };
const BOTTOM_PHOTOS: Rect = { x: 0.06, y: 0.045, w: 0.88, h: 0.68 };
const BOTTOM_TEXT: Rect = { x: 0.08, y: 0.76, w: 0.84, h: 0.2 };
const TOP_TEXT: Rect = { x: 0.08, y: 0.045, w: 0.84, h: 0.15 };
const TOP_PHOTOS: Rect = { x: 0.06, y: 0.215, w: 0.88, h: 0.74 };
const BLEED: Rect = { x: 0, y: 0, w: 1, h: 1 };

const round = (n: number) => Math.round(n * 10000) / 10000;
const clean = (r: Rect): Rect => ({ x: round(r.x), y: round(r.y), w: round(r.w), h: round(r.h), ...(r.r ? { r: r.r } : {}) });

/** 行ごとの枚数（comp）で並べる。weights で行の高さの比率を変えられる */
function rows(area: Rect, comp: number[], gap = GAP, weights?: number[]): Rect[] {
  const gapH = gap * HW;
  const ws = weights ?? comp.map(() => 1);
  const total = ws.reduce((a, b) => a + b, 0);
  const available = area.h - gapH * (comp.length - 1);
  const cells: Rect[] = [];
  let y = area.y;
  comp.forEach((k, i) => {
    const h = (available * ws[i]) / total;
    const w = (area.w - gap * (k - 1)) / k;
    for (let j = 0; j < k; j++) cells.push({ x: area.x + j * (w + gap), y, w, h });
    y += h + gapH;
  });
  return cells;
}

/** 列ごとの枚数で並べる（縦に積む） */
function cols(area: Rect, comp: number[], gap = GAP, weights?: number[], rowWeights?: (col: number, k: number) => number[]): Rect[] {
  const gapH = gap * HW;
  const ws = weights ?? comp.map(() => 1);
  const total = ws.reduce((a, b) => a + b, 0);
  const available = area.w - gap * (comp.length - 1);
  const cells: Rect[] = [];
  let x = area.x;
  comp.forEach((k, i) => {
    const w = (available * ws[i]) / total;
    const rw = rowWeights?.(i, k) ?? Array.from({ length: k }, () => 1);
    const rTotal = rw.reduce((a, b) => a + b, 0);
    const hAvail = area.h - gapH * (k - 1);
    let y = area.y;
    for (let j = 0; j < k; j++) {
      const h = (hAvail * rw[j]) / rTotal;
      cells.push({ x, y, w, h });
      y += h + gapH;
    }
    x += w + gap;
  });
  return cells;
}

/** 小さな決まった乱数（同じ型はいつも同じ見た目になる） */
function jitter(i: number, seed: number): number {
  const v = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v) - 0.5;
}

/** 写真をちらす（少しずつ傾ける） */
function scatter(n: number, seed: number, area: Rect = AREA): Rect[] {
  // 写真がいちばん大きくなる列の数を選ぶ
  let c = 1;
  let best = 0;
  for (let k = 1; k <= n; k++) {
    const rowsK = Math.ceil(n / k);
    const sizeK = Math.min(area.w / k, area.h / rowsK / HW);
    if (sizeK > best + 1e-6) {
      best = sizeK;
      c = k;
    }
  }
  if (n === 2 && seed % 2 === 1) c = 2;
  const r = Math.ceil(n / c);
  const cw = area.w / c;
  const ch = area.h / r;
  const size = Math.min(cw * 0.9, (ch * 0.9) / HW);
  const cells: Rect[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / c);
    const inRow = row === r - 1 ? n - row * c : c;
    const col = i % c;
    const offset = ((c - inRow) * cw) / 2;
    const cx = area.x + offset + cw * (col + 0.5) + jitter(i, seed) * cw * 0.12;
    const cy = area.y + ch * (row + 0.5) + jitter(i + 7, seed) * ch * 0.1;
    const w = size * (0.92 + jitter(i + 3, seed) * 0.1);
    const h = w * HW * (seed % 2 === 0 ? 1 : 0.82);
    const angle = Math.round(jitter(i + 11, seed) * 16 + (i % 2 === 0 ? -3 : 3));
    cells.push({ x: cx - w / 2, y: cy - h / 2, w, h, r: angle });
  }
  return cells;
}

/** ななめに並べる（少し重ねる） */
function diagonal(n: number): Rect[] {
  const w = n === 2 ? 0.58 : n === 3 ? 0.48 : n === 4 ? 0.42 : 0.36;
  const h = w * HW;
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    return { x: 0.07 + (0.86 - w) * t, y: 0.05 + (0.9 - h) * t, w, h, r: i % 2 === 0 ? -4 : 4 };
  });
}

/** まるく並べる（真ん中に文字） */
function ring(n: number): { cells: Rect[]; text: Rect } {
  const radius = 0.31;
  const size = Math.min(0.27, ((2 * Math.PI * radius) / n) * 0.82);
  const cells = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const cx = 0.5 + Math.cos(a) * radius;
    const cy = 0.5 + Math.sin(a) * radius * HW;
    return { x: cx - size / 2, y: cy - (size * HW) / 2, w: size, h: size * HW };
  });
  return { cells, text: { x: 0.3, y: 0.42, w: 0.4, h: 0.16 } };
}

/** 1 枚を大きく、残りを下に */
function heroTop(n: number, area: Rect = AREA): Rect[] {
  const rest = n - 1;
  if (rest <= 4) return rows(area, [1, rest], GAP, [2.2, 1]);
  const a = Math.ceil(rest / 2);
  return rows(area, [1, a, rest - a], GAP, [2, 1, 1]);
}

/** 1 枚を左に大きく、残りを右に縦に */
function heroLeft(n: number, area: Rect = AREA): Rect[] {
  const rest = n - 1;
  const big = { ...area, w: area.w * (rest > 5 ? 0.5 : 0.6) };
  const side = { x: area.x + big.w + GAP, y: area.y, w: area.w - big.w - GAP, h: area.h };
  const sideCells = rest > 5 ? cols(side, [Math.ceil(rest / 2), Math.floor(rest / 2)]) : rows(side, Array(rest).fill(1));
  return [big, ...sideCells];
}

/** れんが積み（列ごとに高さを変える） */
function masonry(n: number): Rect[] {
  const c = n <= 4 ? 2 : 3;
  const base = Math.floor(n / c);
  const comp = Array.from({ length: c }, (_, i) => base + (i < n % c ? 1 : 0));
  return cols(AREA, comp, GAP, undefined, (col, k) =>
    Array.from({ length: k }, (_, j) => ((j + col) % 2 === 0 ? 1.5 : 1)),
  );
}

/** フィルムのように縦 1 列（右に文字） */
function film(n: number): { cells: Rect[]; text: Rect } {
  return {
    cells: rows({ x: 0.08, y: 0.045, w: 0.46, h: 0.91 }, Array(n).fill(1), 0.016),
    text: { x: 0.6, y: 0.08, w: 0.34, h: 0.84 },
  };
}

/** 枚数ごとの「行の組み方」 */
const COMPS: Record<number, number[][]> = {
  2: [[2], [1, 1]],
  3: [[3], [1, 2], [2, 1], [1, 1, 1]],
  4: [[2, 2], [1, 3], [3, 1], [1, 2, 1]],
  5: [[2, 3], [3, 2], [1, 2, 2], [2, 1, 2]],
  6: [[2, 2, 2], [3, 3], [1, 2, 3], [3, 1, 2]],
  7: [[2, 3, 2], [3, 1, 3], [1, 3, 3], [2, 2, 3]],
  8: [[2, 2, 2, 2], [3, 2, 3], [4, 4], [2, 3, 3]],
  9: [[3, 3, 3], [2, 2, 2, 3], [1, 4, 4], [2, 3, 2, 2]],
  10: [[3, 4, 3], [2, 3, 3, 2], [4, 2, 4], [2, 2, 2, 2, 2]],
  11: [[4, 3, 4], [3, 3, 2, 3], [2, 3, 3, 3], [3, 2, 3, 3]],
  12: [[3, 3, 3, 3], [4, 4, 4], [2, 4, 2, 4], [2, 2, 2, 2, 2, 2]],
};

function buildLayouts(): PhotoLayout[] {
  const list: PhotoLayout[] = [];
  const add = (id: string, count: number, label: string, cells: Rect[], text?: Rect) => {
    if (list.some((l) => l.id === id)) return;
    list.push({ id, count, label, cells: cells.map(clean), text: text && clean(text) });
  };

  // 0 枚：文字だけ
  add('0-text', 0, '文字だけ', [], { x: 0.08, y: 0.06, w: 0.84, h: 0.88 });
  add('0-card', 0, 'カード', [], { x: 0.16, y: 0.3, w: 0.68, h: 0.4 });
  add('0-top', 0, '上に文字', [], { x: 0.08, y: 0.06, w: 0.84, h: 0.45 });

  // 1 枚
  add('1-text-b-1', 1, '写真＋下に文字', rows(BOTTOM_PHOTOS, [1]), BOTTOM_TEXT);
  add('1-grid-1', 1, '大きく 1 枚', rows(AREA, [1]));
  add('1-text-t-1', 1, '上に文字＋写真', rows(TOP_PHOTOS, [1]), TOP_TEXT);
  add('1-bleed', 1, 'ページいっぱい', [BLEED]);
  add('1-bleed-half', 1, '上半分いっぱい', [{ x: 0, y: 0, w: 1, h: 0.58 }], { x: 0.08, y: 0.63, w: 0.84, h: 0.32 });
  add('1-center', 1, '真ん中に小さく', [{ x: 0.17, y: 0.14, w: 0.66, h: 0.66 * HW }], { x: 0.12, y: 0.68, w: 0.76, h: 0.24 });
  add('1-square', 1, '正方形', [{ x: 0.1, y: 0.07, w: 0.8, h: 0.8 * HW }], { x: 0.1, y: 0.7, w: 0.8, h: 0.25 });
  add('1-left', 1, '左に縦長', [{ x: 0.06, y: 0.045, w: 0.54, h: 0.91 }], { x: 0.65, y: 0.08, w: 0.3, h: 0.84 });
  add('1-tilt-a', 1, '傾けて', scatter(1, 1, { x: 0.08, y: 0.05, w: 0.84, h: 0.62 }), { x: 0.1, y: 0.72, w: 0.8, h: 0.22 });
  add('1-tilt-b', 1, '傾けて（逆）', scatter(1, 4, { x: 0.08, y: 0.32, w: 0.84, h: 0.62 }), { x: 0.1, y: 0.05, w: 0.8, h: 0.22 });
  add('1-wide', 1, '横長', [{ x: 0.06, y: 0.25, w: 0.88, h: 0.42 }], { x: 0.08, y: 0.71, w: 0.84, h: 0.24 });
  add('1-band', 1, '帯', [{ x: 0, y: 0.28, w: 1, h: 0.4 }], { x: 0.08, y: 0.72, w: 0.84, h: 0.23 });

  for (let n = 2; n <= 12; n++) {
    const comps = COMPS[n];
    comps.forEach((comp) => add(`${n}-grid-${comp.join('')}`, n, `${comp.join('・')} で並べる`, rows(AREA, comp)));
    comps.slice(0, 2).forEach((comp) =>
      add(`${n}-text-b-${comp.join('')}`, n, '写真＋下に文字', rows(BOTTOM_PHOTOS, comp), BOTTOM_TEXT),
    );
    add(`${n}-text-t-${comps[0].join('')}`, n, '上に文字＋写真', rows(TOP_PHOTOS, comps[0]), TOP_TEXT);
    add(`${n}-bleed`, n, 'すき間なし', rows(BLEED, comps[0], 0.008));
    if (n <= 6) add(`${n}-cols`, n, '縦に並べる', cols(AREA, n <= 3 ? Array(n).fill(1) : [Math.ceil(n / 2), Math.floor(n / 2)]));
    add(`${n}-hero-top`, n, '1 枚を大きく', heroTop(n));
    add(`${n}-hero-left`, n, '左に大きく', heroLeft(n));
    if (n >= 3) add(`${n}-masonry`, n, 'れんが積み', masonry(n));
    add(`${n}-scatter-a`, n, 'ちらす', scatter(n, 2));
    add(`${n}-scatter-b`, n, 'ちらす（横長）', scatter(n, 5));
    if (n <= 5) add(`${n}-diagonal`, n, 'ななめ', diagonal(n));
    if (n <= 6) {
      const f = film(n);
      add(`${n}-film`, n, 'フィルム＋文字', f.cells, f.text);
    }
    if (n >= 4) {
      const ringLayout = ring(n);
      add(`${n}-ring`, n, 'まるく囲む', ringLayout.cells, ringLayout.text);
    }
    if (n >= 3 && n <= 8) add(`${n}-hero-text`, n, '大きく＋文字', heroTop(n, BOTTOM_PHOTOS), BOTTOM_TEXT);
  }
  return list;
}

export const PhotoLayouts: PhotoLayout[] = buildLayouts();

export function layoutsFor(count: number): PhotoLayout[] {
  return PhotoLayouts.filter((l) => l.count === count);
}

export function findLayout(id: string): PhotoLayout | undefined {
  return PhotoLayouts.find((l) => l.id === id);
}

/** 写真の枚数を変えたときの、その枚数のはじめの型 */
export function defaultLayoutFor(count: number): PhotoLayout {
  return layoutsFor(count)[0];
}

/** 型を変える（写真はできるだけそのまま順番に残す） */
export function withLayout(page: NotePage, layoutId: string): NotePage {
  const layout = findLayout(layoutId);
  if (!layout) return page;
  const kept = page.photos.filter((p): p is PhotoRef => p !== null);
  const photos = Array.from({ length: layout.count }, (_, i) => page.photos[i] ?? null);
  // 枚数が減って入りきらない写真は、空いた枠に詰める
  const placed = new Set(photos.filter(Boolean).map((p) => p!.path));
  const leftovers = kept.filter((p) => !placed.has(p.path));
  for (let i = 0; i < photos.length && leftovers.length; i++) if (!photos[i]) photos[i] = leftovers.shift()!;
  return { ...page, layout: layout.id, photos };
}

// ---------------------------------------------------------------------
// シール（アイコン）
// ---------------------------------------------------------------------
export const IconStickerGroups: { key: string; label: string; icons: IconName[] }[] = [
  {
    key: 'feel',
    label: 'きもち',
    icons: [
      'heart-outline', 'star-outline', 'sparkles-outline', 'happy-outline', 'thumbs-up-outline', 'heart-circle-outline',
      'heart-half-outline', 'heart-dislike-outline', 'chatbubble-ellipses-outline', 'chatbubbles-outline', 'bulb-outline', 'flash-outline',
      'diamond-outline', 'infinite-outline', 'hand-left-outline', 'finger-print-outline',
      'sad-outline', 'skull-outline', 'rocket-outline', 'star-half-outline', 'chatbox-ellipses-outline', 'megaphone-outline', 'notifications-outline', 'at-outline',
    ],
  },
  {
    key: 'trip',
    label: 'おでかけ',
    icons: [
      'airplane-outline', 'car-outline', 'train-outline', 'bus-outline', 'boat-outline', 'bicycle-outline',
      'subway-outline', 'map-outline', 'location-outline', 'compass-outline', 'camera-outline', 'navigate-outline',
      'flag-outline', 'trail-sign-outline', 'business-outline', 'earth-outline', 'ticket-outline', 'bag-handle-outline',
    ],
  },
  {
    key: 'food',
    label: 'たべもの',
    icons: [
      'cafe-outline', 'pizza-outline', 'ice-cream-outline', 'fast-food-outline', 'restaurant-outline', 'beer-outline',
      'wine-outline', 'nutrition-outline', 'fish-outline', 'egg-outline', 'beaker-outline', 'cart-outline',
    ],
  },
  {
    key: 'nature',
    label: 'しぜん',
    icons: [
      'sunny-outline', 'moon-outline', 'cloud-outline', 'partly-sunny-outline', 'rainy-outline', 'snow-outline',
      'thunderstorm-outline', 'leaf-outline', 'flower-outline', 'rose-outline', 'planet-outline', 'water-outline',
      'bonfire-outline', 'umbrella-outline', 'paw-outline', 'bug-outline', 'fish-outline', 'cloudy-night-outline',
    ],
  },
  {
    key: 'event',
    label: 'イベント',
    icons: [
      'gift-outline', 'balloon-outline', 'ribbon-outline', 'trophy-outline', 'medal-outline', 'musical-notes-outline',
      'musical-note-outline', 'mic-outline', 'game-controller-outline', 'football-outline', 'basketball-outline', 'baseball-outline',
      'tennisball-outline', 'golf-outline', 'film-outline', 'color-palette-outline', 'brush-outline', 'school-outline',
    ],
  },
  {
    key: 'life',
    label: 'くらし',
    icons: [
      'home-outline', 'book-outline', 'pencil-outline', 'bed-outline', 'shirt-outline', 'glasses-outline',
      'key-outline', 'time-outline', 'alarm-outline', 'calendar-outline', 'mail-outline', 'call-outline',
      'headset-outline', 'tv-outline', 'phone-portrait-outline', 'briefcase-outline', 'barbell-outline', 'cut-outline',
      'cash-outline', 'card-outline', 'wallet-outline', 'lock-closed-outline', 'lock-open-outline', 'thermometer-outline', 'flame-outline', 'battery-charging-outline', 'pint-outline',
    ],
  },
  {
    key: 'mark',
    label: 'しるし',
    icons: [
      'checkmark-circle-outline', 'checkmark-done-outline', 'add-circle-outline', 'close-circle-outline', 'alert-circle-outline', 'help-circle-outline', 'information-circle-outline', 'remove-circle-outline',
      'arrow-forward-circle-outline', 'arrow-up-circle-outline', 'bookmark-outline', 'bookmarks-outline', 'pricetag-outline', 'pricetags-outline', 'paper-plane-outline', 'send-outline', 'pulse-outline', 'analytics-outline',
      'stats-chart-outline', 'podium-outline', 'triangle-outline', 'square-outline', 'ellipse-outline', 'shapes-outline', 'cube-outline', 'prism-outline',
    ],
  },
  {
    key: 'study',
    label: 'まなび',
    icons: [
      'library-outline', 'newspaper-outline', 'document-text-outline', 'clipboard-outline', 'attach-outline', 'calculator-outline', 'laptop-outline', 'desktop-outline', 'watch-outline', 'hourglass-outline', 'stopwatch-outline', 'create-outline',
      'color-wand-outline', 'color-fill-outline', 'flask-outline', 'telescope-outline', 'magnet-outline', 'extension-puzzle-outline',
    ],
  },
  {
    key: 'play',
    label: 'あそび',
    icons: [
      'dice-outline', 'disc-outline', 'radio-outline', 'albums-outline', 'videocam-outline', 'image-outline', 'images-outline', 'aperture-outline', 'walk-outline', 'fitness-outline', 'footsteps-outline', 'body-outline',
      'people-outline', 'person-add-outline', 'man-outline', 'woman-outline', 'storefront-outline', 'basket-outline',
    ],
  },
];

// ---------------------------------------------------------------------
// 形のシール（テープ・リボン・吹き出し など）。ratio は 高さ ÷ 幅
// ---------------------------------------------------------------------
export const Shapes = {
  'tape-plain': { label: 'テープ', ratio: 0.28 },
  'tape-stripe': { label: 'テープ ストライプ', ratio: 0.28 },
  'tape-dot': { label: 'テープ ドット', ratio: 0.28 },
  'tape-check': { label: 'テープ チェック', ratio: 0.28 },
  'tape-grid': { label: 'テープ 方眼', ratio: 0.28 },
  heart: { label: 'ハート', ratio: 0.9 },
  star: { label: 'ほし', ratio: 0.95 },
  sparkle: { label: 'きらきら', ratio: 1 },
  burst: { label: 'ばくはつ', ratio: 1 },
  flower: { label: 'はな', ratio: 1 },
  cloud: { label: 'くも', ratio: 0.62 },
  garland: { label: 'ガーランド', ratio: 0.32 },
  ribbon: { label: 'リボン', ratio: 0.62 },
  wave: { label: 'なみ線', ratio: 0.22 },
  arrow: { label: 'やじるし', ratio: 0.6 },
  scribble: { label: 'ぐるぐる丸', ratio: 0.62 },
  underline: { label: '手書き線', ratio: 0.2 },
  confetti: { label: '紙ふぶき', ratio: 0.7 },
  dotline: { label: '点線', ratio: 0.08 },
  frame: { label: 'わく', ratio: 0.75 },
  branch: { label: 'えだ', ratio: 0.5 },
  circle: { label: 'まる', ratio: 1 },
  corner: { label: 'コーナー飾り', ratio: 1 },
  ticket: { label: 'チケット', ratio: 0.45 },
  speech: { label: '吹き出し', ratio: 0.8 },
  label: { label: 'ラベル', ratio: 0.42 },
  stamp: { label: 'まるスタンプ', ratio: 1 },
  crown: { label: 'おうかん', ratio: 0.7 },
  moon: { label: '三日月', ratio: 1 },
  leaf: { label: 'はっぱ', ratio: 0.6 },
  hearts: { label: 'ハートいっぱい', ratio: 0.6 },
  bunting: { label: 'フラッグ', ratio: 0.36 },
  memo: { label: 'メモ用紙', ratio: 1 },
  rainbow: { label: 'にじ', ratio: 0.55 },
} as const satisfies Record<string, { label: string; ratio: number }>;

export type ShapeKey = keyof typeof Shapes;
export const ShapeOrder = Object.keys(Shapes) as ShapeKey[];

export function shapeRatio(key: string): number {
  return (Shapes as Record<string, { ratio: number }>)[key]?.ratio ?? 1;
}

// ---------------------------------------------------------------------
// 文字のスタイル
// ---------------------------------------------------------------------
export const TextStyles = {
  plain: { label: 'ふつう', sample: 'あいう' },
  bold: { label: 'ふとじ', sample: 'タイトル' },
  marker: { label: 'マーカー', sample: 'マーカー' },
  underline: { label: '下線', sample: 'した線' },
  label: { label: 'ラベル', sample: 'ラベル' },
  box: { label: 'わく', sample: 'わく' },
  bubble: { label: 'ふきだし', sample: 'ふきだし' },
  banner: { label: 'リボン', sample: 'リボン' },
  stamp: { label: 'スタンプ', sample: 'OK' },
  ticket: { label: 'チケット', sample: 'TICKET' },
  date: { label: '日付', sample: '2026.12.16' },
  outline: { label: 'ふちどり', sample: 'ふちどり' },
} as const satisfies Record<string, { label: string; sample: string }>;

export type TextStyleKey = keyof typeof TextStyles;
export const TextStyleOrder = Object.keys(TextStyles) as TextStyleKey[];

/** 文字の欄の大きさ（ページの幅に対する割合） */
export const PageTextSizes: Record<TextSize, { label: string; size: number }> = {
  s: { label: '小', size: 0.038 },
  m: { label: '中', size: 0.046 },
  l: { label: '大', size: 0.058 },
};

// ---------------------------------------------------------------------
// デザインのテンプレート（背景・ふち・飾りのセット）
// ---------------------------------------------------------------------
type ItemSeed = Omit<DecoItem, 'id' | 't'>;

const icon = (key: IconName, x: number, y: number, s: number, color: InkKey, r = 0, badge?: boolean): ItemSeed => ({
  type: 'icon', key, x, y, s, r, color, ...(badge ? { badge } : {}),
});
const shape = (key: ShapeKey, x: number, y: number, s: number, color: InkKey, r = 0): ItemSeed => ({
  type: 'shape', key, x, y, s, r, color,
});
const text = (key: TextStyleKey, value: string, x: number, y: number, s: number, color: InkKey, r = 0): ItemSeed => ({
  type: 'text', key, text: value, x, y, s, r, color,
});

export type DecoTemplate = {
  key: string;
  label: string;
  bg: NotePage['bg'];
  frame: FrameKey;
  textColor?: InkKey;
  items: ItemSeed[];
};

export const DecoTemplates: DecoTemplate[] = [
  { key: 'simple', label: 'シンプル', bg: { kind: 'plain', paper: 'white' }, frame: 'none', items: [] },
  {
    key: 'natural',
    label: 'ナチュラル',
    bg: { kind: 'plain', paper: 'kraft' },
    frame: 'white',
    textColor: 'brown',
    items: [
      shape('tape-plain', 0.5, 0.035, 0.3, 'olive', -2),
      shape('branch', 0.14, 0.95, 0.24, 'olive', -20),
      icon('leaf-outline', 0.92, 0.96, 0.07, 'green', 20),
    ],
  },
  {
    key: 'travel',
    label: '旅の記録',
    bg: { kind: 'grid', paper: 'cream' },
    frame: 'polaroid',
    items: [
      shape('tape-stripe', 0.12, 0.04, 0.26, 'blue', -24),
      icon('airplane-outline', 0.9, 0.04, 0.09, 'navy', 18),
      shape('dotline', 0.73, 0.055, 0.22, 'navy', 8),
      text('stamp', 'TRIP', 0.88, 0.94, 0.04, 'coral', -12),
      icon('location-outline', 0.08, 0.95, 0.07, 'coral'),
    ],
  },
  {
    key: 'birthday',
    label: 'お誕生日',
    bg: { kind: 'polka', paper: 'pink' },
    frame: 'white',
    items: [
      shape('garland', 0.5, 0.04, 0.9, 'coral'),
      icon('gift-outline', 0.09, 0.93, 0.1, 'rose', -10, true),
      icon('balloon-outline', 0.92, 0.9, 0.1, 'blue', 10),
      text('banner', 'HAPPY BIRTHDAY', 0.5, 0.965, 0.038, 'rose'),
    ],
  },
  {
    key: 'cafe',
    label: 'カフェ',
    bg: { kind: 'lined', paper: 'kraft' },
    frame: 'tape',
    textColor: 'brown',
    items: [
      icon('cafe-outline', 0.9, 0.05, 0.1, 'brown', 10, true),
      text('label', 'cafe time', 0.2, 0.04, 0.036, 'brown', -4),
      shape('wave', 0.8, 0.965, 0.3, 'brown'),
    ],
  },
  {
    key: 'night',
    label: '夜空',
    bg: { kind: 'dots', paper: 'navy' },
    frame: 'white',
    items: [
      icon('moon-outline', 0.88, 0.05, 0.1, 'mustard', -15),
      shape('sparkle', 0.1, 0.04, 0.08, 'white'),
      shape('star', 0.2, 0.08, 0.04, 'mustard', 10),
      shape('sparkle', 0.92, 0.94, 0.06, 'mustard'),
      shape('star', 0.08, 0.95, 0.05, 'white', -10),
    ],
  },
  {
    key: 'spring',
    label: '春',
    bg: { kind: 'plain', paper: 'pink' },
    frame: 'rounded',
    items: [
      shape('flower', 0.08, 0.05, 0.12, 'rose', 10),
      shape('flower', 0.17, 0.035, 0.06, 'white', -10),
      shape('tape-dot', 0.82, 0.035, 0.28, 'rose', 6),
      shape('flower', 0.92, 0.94, 0.1, 'rose', 25),
      icon('leaf-outline', 0.84, 0.965, 0.05, 'green', -30),
    ],
  },
  {
    key: 'summer',
    label: '夏',
    bg: { kind: 'stripe', paper: 'sky' },
    frame: 'white',
    items: [
      icon('sunny-outline', 0.9, 0.05, 0.11, 'orange'),
      shape('wave', 0.5, 0.97, 0.9, 'blue'),
      icon('boat-outline', 0.1, 0.04, 0.08, 'navy', -8),
      icon('fish-outline', 0.1, 0.93, 0.07, 'teal', -10),
    ],
  },
  {
    key: 'autumn',
    label: '秋',
    bg: { kind: 'check', paper: 'peach' },
    frame: 'polaroid',
    textColor: 'brown',
    items: [
      icon('leaf-outline', 0.08, 0.05, 0.09, 'orange', -25),
      icon('leaf-outline', 0.17, 0.035, 0.06, 'mustard', 30),
      icon('leaf-outline', 0.92, 0.95, 0.09, 'coral', 120),
      shape('tape-grid', 0.85, 0.035, 0.26, 'brown', 4),
    ],
  },
  {
    key: 'winter',
    label: '冬',
    bg: { kind: 'dots', paper: 'sky' },
    frame: 'shadow',
    textColor: 'navy',
    items: [
      icon('snow-outline', 0.08, 0.05, 0.09, 'blue', 10),
      icon('snow-outline', 0.9, 0.06, 0.07, 'white', -10),
      icon('snow-outline', 0.93, 0.95, 0.08, 'blue', 20),
      shape('sparkle', 0.08, 0.95, 0.06, 'blue'),
    ],
  },
  {
    key: 'pop',
    label: 'ポップ',
    bg: { kind: 'polka', paper: 'lemon' },
    frame: 'sticker',
    items: [
      shape('burst', 0.1, 0.06, 0.16, 'coral', 10),
      shape('star', 0.92, 0.05, 0.1, 'blue', -12),
      shape('confetti', 0.85, 0.94, 0.22, 'purple'),
      text('bubble', 'たのしい！', 0.22, 0.95, 0.04, 'ink', -4),
    ],
  },
  {
    key: 'retro',
    label: 'レトロ',
    bg: { kind: 'diagonal', paper: 'cream' },
    frame: 'stamp',
    textColor: 'brown',
    items: [
      text('ticket', 'ADMIT ONE', 0.2, 0.045, 0.034, 'coral', -6),
      shape('circle', 0.9, 0.06, 0.12, 'teal'),
      text('date', '2026.12.16', 0.82, 0.96, 0.032, 'brown'),
    ],
  },
  {
    key: 'tape',
    label: 'マステいっぱい',
    bg: { kind: 'grid', paper: 'white' },
    frame: 'none',
    items: [
      shape('tape-stripe', 0.08, 0.03, 0.28, 'rose', -35),
      shape('tape-dot', 0.92, 0.03, 0.28, 'mustard', 35),
      shape('tape-check', 0.08, 0.97, 0.28, 'teal', 35),
      shape('tape-plain', 0.92, 0.97, 0.28, 'purple', -35),
    ],
  },
  {
    key: 'love',
    label: 'ラブ',
    bg: { kind: 'plain', paper: 'pink' },
    frame: 'rounded',
    items: [
      shape('heart', 0.1, 0.05, 0.12, 'rose', -12),
      shape('heart', 0.19, 0.03, 0.05, 'coral', 10),
      shape('heart', 0.9, 0.94, 0.1, 'rose', 12),
      text('bubble', 'LOVE', 0.82, 0.04, 0.04, 'rose', 4),
    ],
  },
  {
    key: 'picnic',
    label: 'ピクニック',
    bg: { kind: 'check', paper: 'mint' },
    frame: 'white',
    textColor: 'green',
    items: [
      icon('sunny-outline', 0.09, 0.05, 0.1, 'orange'),
      icon('leaf-outline', 0.91, 0.05, 0.08, 'green', 20),
      icon('ice-cream-outline', 0.9, 0.94, 0.08, 'coral', 10, true),
      text('label', 'picnic', 0.16, 0.96, 0.036, 'green', -4),
    ],
  },
  {
    key: 'live',
    label: 'ライブ',
    bg: { kind: 'plain', paper: 'black' },
    frame: 'film',
    items: [
      icon('musical-notes-outline', 0.1, 0.05, 0.1, 'mustard', -10),
      icon('mic-outline', 0.9, 0.05, 0.09, 'white', 12),
      shape('burst', 0.9, 0.93, 0.14, 'coral'),
      text('outline', 'LIVE!', 0.16, 0.95, 0.06, 'mustard', -8),
    ],
  },
  {
    key: 'pet',
    label: 'ペット',
    bg: { kind: 'check', paper: 'lemon' },
    frame: 'rounded',
    textColor: 'brown',
    items: [
      icon('paw-outline', 0.08, 0.05, 0.08, 'brown', -20),
      icon('paw-outline', 0.17, 0.035, 0.05, 'brown', 15),
      icon('paw-outline', 0.92, 0.95, 0.08, 'brown', 20),
      shape('heart', 0.85, 0.04, 0.07, 'coral', 10),
    ],
  },
  {
    key: 'anniversary',
    label: '記念日',
    bg: { kind: 'border', paper: 'lavender' },
    frame: 'white',
    textColor: 'purple',
    items: [
      shape('ribbon', 0.5, 0.045, 0.16, 'purple'),
      shape('sparkle', 0.1, 0.06, 0.07, 'mustard'),
      shape('sparkle', 0.9, 0.06, 0.07, 'mustard'),
      text('banner', '記念日', 0.5, 0.965, 0.04, 'purple'),
    ],
  },
  {
    key: 'school',
    label: '学校',
    bg: { kind: 'manuscript', paper: 'white' },
    frame: 'line',
    items: [
      icon('pencil-outline', 0.9, 0.05, 0.08, 'ink', 30),
      icon('school-outline', 0.09, 0.05, 0.08, 'navy'),
      text('underline', '思い出', 0.5, 0.96, 0.045, 'navy'),
    ],
  },
  {
    key: 'chalk',
    label: '黒板',
    bg: { kind: 'plain', paper: 'chalk' },
    frame: 'white',
    items: [
      shape('scribble', 0.15, 0.06, 0.2, 'white', -8),
      shape('arrow', 0.86, 0.94, 0.18, 'white', 160),
      text('plain', 'きょうの思い出', 0.7, 0.05, 0.045, 'white', -3),
    ],
  },
  {
    key: 'gradient',
    label: 'ゆうやけ',
    bg: { kind: 'gradient', paper: 'peach' },
    frame: 'sticker',
    textColor: 'brown',
    items: [
      icon('sunny-outline', 0.9, 0.05, 0.1, 'coral'),
      shape('cloud', 0.12, 0.05, 0.2, 'white'),
      shape('cloud', 0.86, 0.95, 0.16, 'white'),
    ],
  },
  {
    key: 'corners',
    label: 'クラシック',
    bg: { kind: 'border', paper: 'cream' },
    frame: 'corners',
    textColor: 'brown',
    items: [
      shape('corner', 0.07, 0.055, 0.1, 'brown'),
      shape('corner', 0.93, 0.055, 0.1, 'brown', 90),
      shape('corner', 0.93, 0.945, 0.1, 'brown', 180),
      shape('corner', 0.07, 0.945, 0.1, 'brown', 270),
    ],
  },
];

/** テンプレートを当てる（テンプレートの飾りだけ入れ替え、自分で置いた飾りは残す） */
export function withTemplate(page: NotePage, template: DecoTemplate): NotePage {
  const own = page.items.filter((item) => !item.t);
  return {
    ...page,
    bg: page.bg.kind === 'photo' && template.key !== 'simple' ? { ...page.bg, paper: template.bg.paper } : { ...template.bg },
    frame: template.frame,
    textColor: template.textColor,
    template: template.key,
    items: [...template.items.map((seed) => ({ ...seed, id: newId(), t: true })), ...own],
  };
}

/** 新しい飾りを、ページの真ん中あたりに置く */
export function newItem(seed: Omit<ItemSeed, 'x' | 'y'> & Partial<Pick<ItemSeed, 'x' | 'y'>>, index: number): DecoItem {
  const shift = ((index % 5) - 2) * 0.04;
  return { x: 0.5 + shift, y: 0.45 + shift, ...seed, id: newId() };
}
