/**
 * Sharemin のデザインの基本（色・文字・余白・角丸）
 *
 * 色は「テーマ」ごとに 1 つのアクセントカラーを決め、
 * 背景や枠線などはそのアクセントを少しだけ混ぜて自動で作ります。
 * こうすることで、どのテーマでも全体の色味がそろいます。
 */
import '@/global.css';

import { Platform } from 'react-native';

// ---------------------------------------------------------------------
// テーマ
// ---------------------------------------------------------------------
export type ThemeName = 'blue' | 'mint' | 'lavender' | 'coral' | 'mono';
export type ColorMode = 'system' | 'light' | 'dark';

export const DEFAULT_THEME: ThemeName = 'blue';

type ThemeSeed = { label: string; light: string; dark: string };

/** 各テーマのアクセントカラー（ライト用・ダーク用） */
export const ThemeSeeds: Record<ThemeName, ThemeSeed> = {
  blue: { label: 'ブルー', light: '#3B6FE0', dark: '#7FA4FF' },
  mint: { label: 'ミント', light: '#1E9488', dark: '#5ECFC1' },
  lavender: { label: 'ラベンダー', light: '#6E5BD6', dark: '#A796FF' },
  coral: { label: 'コーラル', light: '#D9654A', dark: '#FF9C84' },
  mono: { label: 'モノトーン', light: '#2F3540', dark: '#DCE0E6' },
};

export const ThemeOrder: ThemeName[] = ['blue', 'mint', 'lavender', 'coral', 'mono'];

export type Palette = {
  /** 画面の背景 */
  background: string;
  /** カードや入力欄の背景 */
  surface: string;
  /** 押したとき・選んだときの背景 */
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  /** アクセントカラー */
  primary: string;
  /** アクセントカラーの上に置く文字 */
  onPrimary: string;
  /** アクセントカラーをうすくした背景（バッジ・選択中のチップなど） */
  primarySoft: string;
  danger: string;
  dangerSoft: string;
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

export function buildPalette(theme: ThemeName, mode: 'light' | 'dark'): Palette {
  const seed = ThemeSeeds[theme];
  if (mode === 'light') {
    const accent = seed.light;
    return {
      background: mix('#F7F8FA', accent, 0.035),
      surface: '#FFFFFF',
      surfaceMuted: mix('#F1F2F5', accent, 0.06),
      border: mix('#E4E6EB', accent, 0.08),
      text: mix('#1B1F27', accent, 0.08),
      textSecondary: mix('#646B78', accent, 0.08),
      textTertiary: mix('#9AA0AB', accent, 0.08),
      primary: accent,
      onPrimary: '#FFFFFF',
      primarySoft: mix('#FFFFFF', accent, 0.12),
      danger: '#D14343',
      dangerSoft: '#FBECEC',
    };
  }
  const accent = seed.dark;
  return {
    background: mix('#0E1013', accent, 0.04),
    surface: mix('#171A1F', accent, 0.05),
    surfaceMuted: mix('#21252B', accent, 0.06),
    border: mix('#2C3037', accent, 0.08),
    text: mix('#F2F3F5', accent, 0.05),
    textSecondary: mix('#A4AAB4', accent, 0.08),
    textTertiary: mix('#6D737D', accent, 0.08),
    primary: accent,
    onPrimary: mix('#0E1013', accent, 0.1),
    primarySoft: mix('#171A1F', accent, 0.2),
    danger: '#FF7A7A',
    dangerSoft: '#3A2020',
  };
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
// 文字（Zen Maru Gothic。太さごとに別のフォントとして読み込みます）
// ---------------------------------------------------------------------
export const FontFamily = {
  regular: 'ZenMaruGothic_400Regular',
  bold: 'ZenMaruGothic_700Bold',
} as const;

export const Typography = {
  display: { fontFamily: FontFamily.bold, fontSize: 26, lineHeight: 36, letterSpacing: 0.2 },
  title: { fontFamily: FontFamily.bold, fontSize: 20, lineHeight: 28 },
  heading: { fontFamily: FontFamily.bold, fontSize: 16, lineHeight: 24 },
  body: { fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 23 },
  label: { fontFamily: FontFamily.bold, fontSize: 13, lineHeight: 19 },
  small: { fontFamily: FontFamily.regular, fontSize: 12, lineHeight: 18 },
} as const;

export type TypographyVariant = keyof typeof Typography;

// ---------------------------------------------------------------------
// 余白・角丸・幅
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

export const Radius = {
  small: 8,
  medium: 12,
  large: 16,
  pill: 999,
} as const;

export const MaxContentWidth = 640;

export const Fonts = Platform.select({
  web: { mono: 'var(--font-mono)' },
  default: { mono: 'monospace' },
});
