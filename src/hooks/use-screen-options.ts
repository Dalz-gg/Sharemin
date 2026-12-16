import { FontFamily } from '@/constants/theme';

import { useTheme } from './use-theme';

/** すべての Stack 画面で共通のヘッダーの見た目 */
export function useStackScreenOptions() {
  const theme = useTheme();
  return {
    headerBackButtonDisplayMode: 'minimal' as const,
    headerShadowVisible: false,
    headerTintColor: theme.text,
    headerStyle: { backgroundColor: theme.background },
    headerTitleStyle: { fontFamily: FontFamily.bold, fontSize: 17, color: theme.text },
    contentStyle: { backgroundColor: theme.background },
  };
}
