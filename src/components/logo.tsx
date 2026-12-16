import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { AppText } from './ui';

/** Sharemin のマーク：重なり合う 2 つの吹き出し（「共有」のイメージ） */
export function LogoMark({ size = 56 }: { size?: number }) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="Sharemin">
      <Circle cx="26" cy="28" r="18" fill={theme.primary} />
      <Path d="M14 40 L11 52 L24 44 Z" fill={theme.primary} />
      <Circle cx="40" cy="34" r="16" fill={theme.primary} opacity={0.35} />
      <Path d="M50 44 L54 55 L42 48 Z" fill={theme.primary} opacity={0.35} />
      <Circle cx="20" cy="28" r="2.6" fill={theme.onPrimary} />
      <Circle cx="28" cy="28" r="2.6" fill={theme.onPrimary} />
    </Svg>
  );
}

export function Logo({ size = 56 }: { size?: number }) {
  return (
    <View style={styles.row}>
      <LogoMark size={size} />
      <AppText variant="display" style={{ fontSize: size * 0.5, lineHeight: size * 0.7 }}>
        Sharemin
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: Spacing.two },
});
