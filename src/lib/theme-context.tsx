import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';

import {
  buildPalette,
  DEFAULT_THEME,
  ThemeSeeds,
  type ColorMode,
  type Palette,
  type ThemeName,
} from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { readPreference, writePreference } from './preferences';

type ThemeState = {
  theme: ThemeName;
  mode: ColorMode;
  /** 実際に表示している明るさ（mode が system のときは端末の設定に合わせる） */
  scheme: 'light' | 'dark';
  palette: Palette;
  setTheme: (theme: ThemeName) => void;
  setMode: (mode: ColorMode) => void;
};

const ThemeContext = createContext<ThemeState | null>(null);

function initialTheme(): ThemeName {
  const saved = readPreference('theme');
  return saved && saved in ThemeSeeds ? (saved as ThemeName) : DEFAULT_THEME;
}

function initialMode(): ColorMode {
  const saved = readPreference('colorMode');
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function AppThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [theme, setThemeState] = useState<ThemeName>(initialTheme);
  const [mode, setModeState] = useState<ColorMode>(initialMode);

  const scheme: 'light' | 'dark' = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;

  const value = useMemo<ThemeState>(
    () => ({
      theme,
      mode,
      scheme,
      palette: buildPalette(theme, scheme),
      setTheme: (next) => {
        setThemeState(next);
        writePreference('theme', next);
      },
      setMode: (next) => {
        setModeState(next);
        writePreference('colorMode', next);
      },
    }),
    [theme, mode, scheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeState {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useAppTheme は AppThemeProvider の中で使ってください');
  return value;
}
