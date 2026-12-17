import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import {
  buildPalette,
  buildTypography,
  DEFAULT_FONT_SET,
  DEFAULT_THEME,
  FontSets,
  LegacyThemeNames,
  setCurrentFonts,
  Themes,
  type ColorMode,
  type FontNames,
  type FontSetName,
  type Palette,
  type ThemeName,
  type TypographySet,
} from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { loadFontSet } from './fonts';
import { readPreference, writePreference } from './preferences';

type ThemeState = {
  theme: ThemeName;
  mode: ColorMode;
  /** 実際に表示している明るさ（mode が system のときは端末の設定に合わせる） */
  scheme: 'light' | 'dark';
  palette: Palette;
  fontSet: FontSetName;
  fonts: FontNames;
  typography: TypographySet;
  /** 最初の書体を読み込み終えたか */
  fontsReady: boolean;
  setTheme: (theme: ThemeName) => void;
  setMode: (mode: ColorMode) => void;
  /** 書体を変える（読み込み終わってから切り替わる） */
  setFontSet: (set: FontSetName) => Promise<void>;
};

const ThemeContext = createContext<ThemeState | null>(null);

function initialTheme(): ThemeName {
  const saved = readPreference('theme');
  if (saved && saved in Themes) return saved as ThemeName;
  if (saved && saved in LegacyThemeNames) return LegacyThemeNames[saved];
  return DEFAULT_THEME;
}

function initialMode(): ColorMode {
  const saved = readPreference('colorMode');
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

function initialFontSet(): FontSetName {
  const saved = readPreference('fontSet');
  const set = saved && saved in FontSets ? (saved as FontSetName) : DEFAULT_FONT_SET;
  setCurrentFonts(FontSets[set].names);
  return set;
}

export function AppThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [theme, setThemeState] = useState<ThemeName>(initialTheme);
  const [mode, setModeState] = useState<ColorMode>(initialMode);
  const [fontSet, setFontSetState] = useState<FontSetName>(initialFontSet);
  const [fontsReady, setFontsReady] = useState(false);

  // 最初の書体を読み込む（失敗しても端末の書体で続ける）
  useEffect(() => {
    let alive = true;
    loadFontSet(fontSet)
      .catch(() => {})
      .finally(() => {
        if (alive) setFontsReady(true);
      });
    return () => {
      alive = false;
    };
    // 最初の 1 回だけ。切り替えは setFontSet で読み込んでから行う
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scheme: 'light' | 'dark' = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;

  const value = useMemo<ThemeState>(() => {
    const fonts = FontSets[fontSet].names;
    return {
      theme,
      mode,
      scheme,
      palette: buildPalette(theme, scheme),
      fontSet,
      fonts,
      typography: buildTypography(fonts),
      fontsReady,
      setTheme: (next) => {
        setThemeState(next);
        writePreference('theme', next);
      },
      setMode: (next) => {
        setModeState(next);
        writePreference('colorMode', next);
      },
      setFontSet: async (next) => {
        await loadFontSet(next).catch(() => {});
        setCurrentFonts(FontSets[next].names);
        setFontSetState(next);
        writePreference('fontSet', next);
      },
    };
  }, [theme, mode, scheme, fontSet, fontsReady]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeState {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useAppTheme は AppThemeProvider の中で使ってください');
  return value;
}
