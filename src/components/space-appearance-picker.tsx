import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { SpaceIcons, SpaceTones, Spacing, type SpaceIconKey, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { PopIn, PressableScale } from './motion';
import { AppText } from './ui';

/** スペースの色（中くらいの濃さ）の上にのせるチェックの色。どのテーマでも白 */
const ON_TONE = '#FFFFFF';

/** スペースのアイコンと色を選ぶ部品 */
export function SpaceAppearancePicker({
  icon,
  color,
  onChangeIcon,
  onChangeColor,
}: {
  icon: string;
  color: string;
  onChangeIcon: (icon: SpaceIconKey) => void;
  onChangeColor: (color: string) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.container}>
      <AppText variant="label" color="textSecondary">
        アイコン
      </AppText>
      <View style={styles.grid}>
        {(Object.keys(SpaceIcons) as SpaceIconKey[]).map((key) => {
          const selected = key === icon;
          return (
            <PressableScale
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`アイコン ${key}`}
              accessibilityState={{ selected }}
              onPress={() => onChangeIcon(key)}
              scaleTo={0.9}
              style={[
                styles.iconChoice,
                {
                  backgroundColor: selected ? `${color}22` : theme.surface,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}>
              <Ionicons name={SpaceIcons[key]} size={22} color={selected ? color : theme.textSecondary} />
            </PressableScale>
          );
        })}
      </View>

      <AppText variant="label" color="textSecondary">
        色
      </AppText>
      <View style={styles.grid}>
        {SpaceTones.map((tone) => {
          const selected = tone.color === color;
          return (
            <PressableScale
              key={tone.key}
              accessibilityRole="button"
              accessibilityLabel={`色 ${tone.label}`}
              accessibilityState={{ selected }}
              onPress={() => onChangeColor(tone.color)}
              scaleTo={0.9}
              style={[styles.colorRing, { borderColor: selected ? theme.primary : 'transparent' }]}>
              <View style={[styles.colorDot, { backgroundColor: tone.color }]}>
                {selected && (
                  <PopIn>
                    <Ionicons name="checkmark" size={18} color={ON_TONE} />
                  </PopIn>
                )}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginBottom: Spacing.two },
  iconChoice: {
    borderRadius: Radius.medium,
    width: 48,
    height: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 色見本も medium の角丸。選んだものは外側に枠
  colorRing: { borderRadius: Radius.medium + 3, padding: 3, borderWidth: 1.5 },
  colorDot: {
    borderRadius: Radius.medium,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
