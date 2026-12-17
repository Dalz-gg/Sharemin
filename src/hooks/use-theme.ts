import type { FontNames, Palette, TypographySet } from '@/constants/theme';
import { useAppTheme } from '@/lib/theme-context';

/** いま使っているテーマの色 */
export function useTheme(): Palette {
  return useAppTheme().palette;
}

/** いま選ばれている書体の名前（fontFamily に入れる） */
export function useFontNames(): FontNames {
  return useAppTheme().fonts;
}

/** いま選ばれている書体での文字の大きさ・行の高さ（AppText の variant と同じ） */
export function useTypography(): TypographySet {
  return useAppTheme().typography;
}
