import type { Palette } from '@/constants/theme';
import { useAppTheme } from '@/lib/theme-context';

/** いま使っているテーマの色 */
export function useTheme(): Palette {
  return useAppTheme().palette;
}
