import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Radius, SpaceIcons, SpaceTones, Spacing, type SpaceIconKey } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { PopIn, PressableScale } from './motion';
import { AppText } from './ui';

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
                  borderColor: selected ? color : theme.border,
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
              style={[styles.colorRing, { borderColor: selected ? tone.color : 'transparent' }]}>
              <View style={[styles.colorDot, { backgroundColor: tone.color }]}>
                {selected && (
                  <PopIn>
                    <Ionicons name="checkmark" size={18} color="#FFFFFF" />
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
    width: 48,
    height: 48,
    borderRadius: Radius.medium,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorRing: { padding: 3, borderRadius: Radius.pill, borderWidth: 2 },
  colorDot: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
