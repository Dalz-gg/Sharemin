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
    // 次の画面は右からすべって出てくる（iPhone と同じ動きに Android もそろえる）
    animation: 'slide_from_right' as const,
  };
}

/** 下から出てくる画面（作成・編集など）の共通設定 */
export const modalScreenOptions = {
  presentation: 'modal' as const,
  animation: 'slide_from_bottom' as const,
};
