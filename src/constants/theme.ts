/**
 * Sharemin の色・余白・文字の設定。
 * ライトモードとダークモードの両方を定義しています。
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1F1A17',
    textSecondary: '#6B635E',
    background: '#FFFBF7',
    backgroundElement: '#F5EEE8',
    backgroundSelected: '#EADFD6',
    border: '#E6DCD3',
    primary: '#FF7A59',
    onPrimary: '#FFFFFF',
    danger: '#D93F3F',
  },
  dark: {
    text: '#F7F2EE',
    textSecondary: '#B5ACA6',
    background: '#151211',
    backgroundElement: '#221E1C',
    backgroundSelected: '#302A27',
    border: '#3A3330',
    primary: '#FF8D70',
    onPrimary: '#1F1A17',
    danger: '#FF6B6B',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** スペースに選べる色 */
export const SpaceColors = ['#FF7A59', '#F5B83D', '#4CBF8A', '#3FA7D6', '#7C6CF2', '#E85D9A'] as const;

/** スペースに選べるアイコン */
export const SpaceIcons = ['🏠', '🌸', '✈️', '🎮', '🍰', '🎵', '📚', '⚽', '🐶', '⭐'] as const;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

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
  large: 20,
} as const;

export const MaxContentWidth = 640;
