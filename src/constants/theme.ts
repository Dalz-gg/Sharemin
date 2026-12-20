/**
 * Sharemin のデザインの基本（色・文字・余白・角）
 *
 * デザインの方針（「紙と墨」を残して、引き算ですっきり）
 *  ・背景はテーマの一色。カードは細い枠を主役にし、影は弱く添えるだけにする
 *  ・飾り（テープ・ハンコ・蛍光ペン）は効く場所だけに残し、存在感は弱める
 *  ・見出しは見出し用の書体、日付や番号は等幅の英数字（meta）で小さく添える
 *  ・色は「テーマ」ごとに、紙・墨・アクセント・マーカー（蛍光ペン）・影をまとめて決める
 */
import '@/global.css';

import { Platform } from 'react-native';

// ---------------------------------------------------------------------
// カラーテーマ（1 色ではなく、その色を基調にした配色ひとそろい）
// ---------------------------------------------------------------------
export type ThemeName = 'washi' | 'umi' | 'mori' | 'yugure' | 'sakura' | 'fuji' | 'kohi' | 'sumi';
export type ColorMode = 'system' | 'light' | 'dark';

export const DEFAULT_THEME: ThemeName = 'umi';

export type Palette = {
  /** 画面の背景（紙） */
  background: string;
  /** カードや入力欄の背景 */
  surface: string;
  /** 押したとき・選んだとき・済んだものの背景 */
  surfaceMuted: string;
  /** うすい区切り線 */
  border: string;
  /** 墨の線（カードの枠・見出しの下線） */
  line: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  /** アクセントカラー（ボタン・ハンコ・選択中） */
  primary: string;
  /** アクセントカラーの上に置く文字 */
  onPrimary: string;
  /** アクセントカラーをうすくした背景 */
  primarySoft: string;
  /** 2 つめの色（アクセントと組み合わせる差し色） */
  accent: string;
  /** 蛍光ペン（強調・マスキングテープ・選択中のタブ） */
  marker: string;
  /** カードのずらした影 */
  shadow: string;
  /** 紙の方眼の点 */
  grid: string;
  /** 土曜日などに使う青 */
  info: string;
  danger: string;
  dangerSoft: string;
};

type ThemeDef = {
  label: string;
  /** 設定画面に出す、ひとことの説明 */
  description: string;
  light: Palette;
  dark: Palette;
};

// 色を混ぜる小さな計算
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** base に accent を amount（0〜1）の割合で混ぜる */
export function mix(base: string, accent: string, amount: number): string {
  const a = hexToRgb(base);
  const b = hexToRgb(accent);
  return rgbToHex([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as [number, number, number]);
}

type Seed = {
  paper: string;
  card: string;
  ink: string;
  primary: string;
  accent: string;
  marker: string;
  shadow: string;
  grid: string;
  info: string;
};

/** 紙・墨・色の組み合わせから、明るいときの配色を作る */
function lightPalette(s: Seed): Palette {
  return {
    background: s.paper,
    surface: s.card,
    surfaceMuted: mix(s.paper, s.ink, 0.045),
    border: mix(s.paper, s.ink, 0.13),
    line: s.ink,
    text: s.ink,
    textSecondary: mix(s.ink, s.paper, 0.25),
    textTertiary: mix(s.ink, s.paper, 0.38),
    primary: s.primary,
    onPrimary: '#FFFFFF',
    primarySoft: mix(s.card, s.primary, 0.12),
    accent: s.accent,
    marker: s.marker,
    shadow: s.shadow,
    grid: s.grid,
    info: s.info,
    danger: '#B23A3A',
    dangerSoft: mix(s.card, '#B23A3A', 0.1),
  };
}

/** 同じ組み合わせから、暗いとき（夜の紙）の配色を作る */
function darkPalette(s: Seed): Palette {
  const paper = mix('#121315', s.ink, 0.25);
  const card = mix('#1B1C1F', s.ink, 0.25);
  const ink = mix('#ECE8DF', s.paper, 0.3);
  const primary = mix(s.primary, '#FFFFFF', 0.28);
  return {
    background: paper,
    surface: card,
    surfaceMuted: mix(card, ink, 0.06),
    border: mix(paper, ink, 0.13),
    line: mix(paper, ink, 0.55),
    text: ink,
    textSecondary: mix(ink, paper, 0.25),
    textTertiary: mix(ink, paper, 0.38),
    primary,
    onPrimary: paper,
    primarySoft: mix(card, primary, 0.2),
    accent: mix(s.accent, '#FFFFFF', 0.25),
    marker: mix(s.marker, paper, 0.55),
    shadow: '#070708',
    grid: mix(paper, ink, 0.1),
    info: mix(s.info, '#FFFFFF', 0.35),
    danger: '#F07C6E',
    dangerSoft: mix(card, '#F07C6E', 0.15),
  };
}

function defineTheme(label: string, description: string, seed: Seed): ThemeDef {
  return { label, description, light: lightPalette(seed), dark: darkPalette(seed) };
}

export const Themes: Record<ThemeName, ThemeDef> = {
  washi: defineTheme('和紙', '生成りの紙に墨と朱。落ち着いた標準の配色', {
    paper: '#F3F0E8', card: '#FFFDF8', ink: '#1F2733', primary: '#B5462F', accent: '#2F5D7C',
    marker: '#E6D49A', shadow: '#D9D2C2', grid: '#DCD6C9', info: '#2F5D7C',
  }),
  umi: defineTheme('海', '藍の海と白い砂浜。夕日のオレンジを差し色に', {
    paper: '#EEF2F2', card: '#FBFDFD', ink: '#14283A', primary: '#1F5F8B', accent: '#D9783F',
    marker: '#A9D4DC', shadow: '#C9D7DC', grid: '#D2DDE0', info: '#1F5F8B',
  }),
  mori: defineTheme('森', '深い緑と苔、木の幹の茶色', {
    paper: '#EEF0E7', card: '#FBFCF6', ink: '#1E2A22', primary: '#2F6B4A', accent: '#9A5F2C',
    marker: '#D3DFA6', shadow: '#D2D8C6', grid: '#D6DBCC', info: '#2F5F7A',
  }),
  yugure: defineTheme('夕暮れ', '茜色の空と、暮れていく紫', {
    paper: '#F5EEE9', card: '#FFFBF7', ink: '#2B2030', primary: '#A8493E', accent: '#5A4E8C',
    marker: '#F0CBA6', shadow: '#E3D3CA', grid: '#E7DAD2', info: '#4B5E9C',
  }),
  sakura: defineTheme('桜', '花びらの淡い桃色と、若葉の緑', {
    paper: '#F7F0F0', card: '#FFFCFC', ink: '#2A2328', primary: '#B4506E', accent: '#5E7F52',
    marker: '#F2CAD4', shadow: '#E8D6DA', grid: '#EADCDF', info: '#4F6A9C',
  }),
  fuji: defineTheme('藤', '藤の花のうす紫に、金のひとさし', {
    paper: '#F1EFF5', card: '#FDFCFF', ink: '#221E33', primary: '#6B4FA0', accent: '#B9803A',
    marker: '#D9CCF0', shadow: '#D8D3E3', grid: '#DDD8E8', info: '#3F5E9C',
  }),
  kohi: defineTheme('珈琲', 'ミルクの泡と、深煎りの茶色', {
    paper: '#F2EDE6', card: '#FFFCF8', ink: '#2A211B', primary: '#7A4E2D', accent: '#4E7A6A',
    marker: '#E4CFAE', shadow: '#DDD2C4', grid: '#E0D6C9', info: '#3F5E7C',
  }),
  sumi: defineTheme('墨', '白と黒だけ。朱をひとさじ', {
    paper: '#F2F2EF', card: '#FFFFFF', ink: '#141414', primary: '#141414', accent: '#C23B22',
    marker: '#E2E2DC', shadow: '#D6D6D0', grid: '#DCDCD6', info: '#2F4F7F',
  }),
};

export const ThemeOrder: ThemeName[] = ['umi', 'washi', 'mori', 'yugure', 'sakura', 'fuji', 'kohi', 'sumi'];

/** 以前のテーマ名（1 色だけのテーマ）からの読みかえ */
export const LegacyThemeNames: Record<string, ThemeName> = {
  blue: 'umi',
  mint: 'mori',
  lavender: 'yugure',
  coral: 'sakura',
  mono: 'sumi',
};

export function buildPalette(theme: ThemeName, mode: 'light' | 'dark'): Palette {
  return Themes[theme][mode];
}

// ---------------------------------------------------------------------
// スペースの色とアイコン
// 色は、どのテーマと並んでも浮かないよう、少し落ち着いたトーンでそろえています
// ---------------------------------------------------------------------
export const SpaceTones = [
  { key: 'blue', label: 'ブルー', color: '#5B7FD6' },
  { key: 'teal', label: 'ティール', color: '#3F9E94' },
  { key: 'sand', label: 'サンド', color: '#C08A55' },
  { key: 'rose', label: 'ローズ', color: '#C26A86' },
  { key: 'violet', label: 'バイオレット', color: '#8A78D2' },
  { key: 'slate', label: 'スレート', color: '#6C7F92' },
] as const;

export const DEFAULT_SPACE_COLOR = SpaceTones[0].color;

/** スペースのアイコン。データベースには左の短い名前を保存します */
export const SpaceIcons = {
  home: 'home-outline',
  heart: 'heart-outline',
  flower: 'flower-outline',
  airplane: 'airplane-outline',
  game: 'game-controller-outline',
  cafe: 'cafe-outline',
  music: 'musical-notes-outline',
  book: 'book-outline',
  ball: 'football-outline',
  paw: 'paw-outline',
  star: 'star-outline',
  camera: 'camera-outline',
} as const;

export type SpaceIconKey = keyof typeof SpaceIcons;
export const DEFAULT_SPACE_ICON: SpaceIconKey = 'home';

export function spaceIconName(key: string) {
  return SpaceIcons[(key in SpaceIcons ? key : DEFAULT_SPACE_ICON) as SpaceIconKey];
}

// ---------------------------------------------------------------------
// 文字（書体のセットは設定から選べる。太さごとに別のフォントとして読み込みます）
// ---------------------------------------------------------------------
export type FontSetName = 'standard' | 'gothic' | 'mincho' | 'maru' | 'kyokasho' | 'tegaki' | 'dot';

export const DEFAULT_FONT_SET: FontSetName = 'gothic';

export type FontNames = {
  /** 本文 */
  regular: string;
  /** 本文の太字・ボタン・ラベル */
  bold: string;
  /** 大きな見出し・日付の数字 */
  display: string;
  /** 日付・番号・件数など（英数字） */
  mono: string;
};

const MONO = 'IBMPlexMono_500Medium';

export const FontSets: Record<FontSetName, { label: string; description: string; names: FontNames }> = {
  standard: {
    label: 'スタンダード',
    description: '見出しは明朝、本文はゴシック',
    names: { regular: 'ZenKakuGothicNew_400Regular', bold: 'ZenKakuGothicNew_700Bold', display: 'ZenOldMincho_900Black', mono: MONO },
  },
  gothic: {
    label: 'ゴシック',
    description: 'すっきり読みやすい',
    names: { regular: 'ZenKakuGothicNew_400Regular', bold: 'ZenKakuGothicNew_700Bold', display: 'ZenKakuGothicNew_900Black', mono: MONO },
  },
  mincho: {
    label: '明朝',
    description: '本や雑誌のように上品',
    names: { regular: 'ZenOldMincho_400Regular', bold: 'ZenOldMincho_700Bold', display: 'ZenOldMincho_900Black', mono: MONO },
  },
  maru: {
    label: '丸ゴシック',
    description: 'やわらかく親しみやすい',
    names: { regular: 'ZenMaruGothic_400Regular', bold: 'ZenMaruGothic_700Bold', display: 'ZenMaruGothic_700Bold', mono: MONO },
  },
  kyokasho: {
    label: '教科書体',
    description: '手で書いたようなノートの文字',
    names: { regular: 'KleeOne_400Regular', bold: 'KleeOne_600SemiBold', display: 'KleeOne_600SemiBold', mono: MONO },
  },
  tegaki: {
    label: '手書き風',
    description: 'ペンでさらっと書いたような文字',
    names: { regular: 'Yomogi_400Regular', bold: 'YuseiMagic_400Regular', display: 'YuseiMagic_400Regular', mono: MONO },
  },
  dot: {
    label: 'ドット',
    description: '昔のゲームのようなドット文字',
    names: {
      regular: 'DotGothic16_400Regular',
      bold: 'DotGothic16_400Regular',
      display: 'DotGothic16_400Regular',
      mono: 'DotGothic16_400Regular',
    },
  },
};

export const FontSetOrder: FontSetName[] = ['gothic', 'standard', 'mincho', 'maru', 'kyokasho', 'tegaki', 'dot'];

export function buildTypography(f: FontNames) {
  return {
    display: { fontFamily: f.display, fontSize: 28, lineHeight: 38, letterSpacing: 0.3 },
    title: { fontFamily: f.display, fontSize: 20, lineHeight: 28, letterSpacing: 0.2 },
    heading: { fontFamily: f.bold, fontSize: 16, lineHeight: 24 },
    body: { fontFamily: f.regular, fontSize: 15, lineHeight: 23 },
    label: { fontFamily: f.bold, fontSize: 13, lineHeight: 19 },
    small: { fontFamily: f.regular, fontSize: 12, lineHeight: 18 },
    /** 日付・番号・件数など。英数字だけで使う */
    meta: { fontFamily: f.mono, fontSize: 11, lineHeight: 16, letterSpacing: 0.8 },
  } as const;
}

export type TypographySet = ReturnType<typeof buildTypography>;
export type TypographyVariant = keyof TypographySet;

/**
 * いま選ばれている書体（AppThemeProvider が書きかえる）
 * 画面では useFontNames() / useTypography() を使ってください。
 * 下の FontFamily・Typography は古いコードのために残しているもので、書体を変えたときに古い書体のまま残ることがあります。
 */
let currentFonts: FontNames = FontSets[DEFAULT_FONT_SET].names;
let currentTypography: TypographySet = buildTypography(currentFonts);

export function setCurrentFonts(f: FontNames) {
  currentFonts = f;
  currentTypography = buildTypography(f);
}

export const FontFamily = {
  get regular() {
    return currentFonts.regular;
  },
  get bold() {
    return currentFonts.bold;
  },
  get display() {
    return currentFonts.display;
  },
  get mono() {
    return currentFonts.mono;
  },
};

export const Typography = new Proxy({} as TypographySet, {
  get: (_, key: string) => currentTypography[key as TypographyVariant],
});

// ---------------------------------------------------------------------
// 余白・角・幅
// ---------------------------------------------------------------------
export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/**
 * 角の丸み。何でも丸くはしない：機能に合わせて使い分ける。
 * ・small  … 札・バッジ・入力欄の内側など小さいもの
 * ・medium … ボタン・入力欄・アイコンの台
 * ・large  … カード・シート
 * ・bubble … トークの吹き出しなど、やわらかく見せたいもの
 * ・pill   … チップ・下のタブバーなど、両端が丸いもの
 * ・round  … 丸（アバターなど）
 * ハンコ（Stamp）やテープ（Tape）は角のあるままにして、紙の手ざわりを残す。
 */
export const Radius = {
  small: 6,
  medium: 10,
  large: 14,
  bubble: 18,
  pill: 999,
  round: 999,
} as const;

/**
 * カードなどの、やわらかい影（color はテーマの shadow）
 * 枠と影の両方を強くしないよう、影は一段弱く・一層だけにする
 */
export function softShadow(color: string, strength: 1 | 2 = 1) {
  return {
    boxShadow: strength === 1 ? `0px 2px 8px ${color}55` : `0px 4px 18px ${color}66`,
  } as const;
}

/** 以前の名前（ずらした影）。今はやわらかい影になる */
export function hardShadow(color: string, _offset = 4) {
  return softShadow(color);
}

export const MaxContentWidth = 640;

export const Fonts = Platform.select({
  web: { mono: 'var(--font-mono)' },
  default: { mono: 'monospace' },
});
