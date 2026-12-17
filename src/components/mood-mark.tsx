/**
 * 日記の気分スタンプ（色のついた丸に、線で描いた顔）
 * 絵文字は使わず、SVG で描いています。
 */
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Moods, MoodOrder, type MoodKey } from '@/lib/documents';

import { AppText } from './ui';

const INK = '#2A2A2E';

/** 気分の色 */
export function useMoodColor(mood: MoodKey): string {
  return Moods[mood].color;
}

/** 顔の中身（目と口）。24×24 の枠で描く */
function Face({ mood }: { mood: MoodKey }) {
  const line = { stroke: INK, strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const eyes = (
    <>
      <Circle cx={9.2} cy={10} r={1.15} fill={INK} />
      <Circle cx={14.8} cy={10} r={1.15} fill={INK} />
    </>
  );
  switch (mood) {
    case 'great':
      return (
        <>
          {eyes}
          <Path d="M8.2 13.2 H15.8 Q15.4 17.2 12 17.2 Q8.6 17.2 8.2 13.2 Z" fill={INK} />
        </>
      );
    case 'good':
      return (
        <>
          {eyes}
          <Path d="M8.8 14 Q12 17 15.2 14" {...line} />
        </>
      );
    case 'okay':
      return (
        <>
          {eyes}
          <Path d="M9.4 15 H14.6" {...line} />
        </>
      );
    case 'tired':
      return (
        <>
          {eyes}
          <Path d="M8.8 16.2 Q12 13.2 15.2 16.2" {...line} />
        </>
      );
    case 'sad':
      return (
        <>
          <Path d="M7.6 8 L10.2 8.9" {...line} />
          <Path d="M16.4 8 L13.8 8.9" {...line} />
          <Circle cx={9.2} cy={11} r={1.15} fill={INK} />
          <Circle cx={14.8} cy={11} r={1.15} fill={INK} />
          <Path d="M8.8 16.6 Q12 13.6 15.2 16.6" {...line} />
        </>
      );
  }
}

/** 気分の顔（色つきの丸）。faded のときは色をうすくする */
export function MoodMark({ mood, size = 24, faded }: { mood: MoodKey; size?: number; faded?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel={Moods[mood].label} opacity={faded ? 0.35 : 1}>
      <Circle cx={12} cy={12} r={11.5} fill={Moods[mood].color} />
      <Face mood={mood} />
    </Svg>
  );
}

/** 一覧などで使う気分の丸 */
export function MoodBadge({ mood, size = 40 }: { mood: MoodKey; size?: number }) {
  return <MoodMark mood={mood} size={size} />;
}

/** 気分がまだないときの小さな点 */
export function MoodPlaceholder({ size = 40, highlight }: { size?: number; highlight?: boolean }) {
  const theme = useTheme();
  const dot = Math.max(8, size * 0.32);
  return (
    <View style={[styles.badge, { width: size, height: size }]}>
      <View
        style={{ width: dot, height: dot, borderRadius: Radius.round, backgroundColor: highlight ? theme.primary : theme.border, opacity: highlight ? 0.45 : 1 }}
      />
    </View>
  );
}

/** 気分を選ぶ（5 つの顔を横に並べる）。同じものをもう一度押すと選択を外す */
export function MoodPicker({ value, onChange }: { value: MoodKey | null; onChange: (mood: MoodKey | null) => void }) {
  return (
    <View style={styles.picker}>
      {MoodOrder.map((mood) => (
        <MoodOption
          key={mood}
          mood={mood}
          selected={value === mood}
          dimmed={value !== null && value !== mood}
          onPress={() => onChange(value === mood ? null : mood)}
        />
      ))}
    </View>
  );
}

function MoodOption({ mood, selected, dimmed, onPress }: { mood: MoodKey; selected: boolean; dimmed: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={Moods[mood].label}
      onPress={onPress}
      style={({ pressed }) => [styles.option, { opacity: pressed ? 0.7 : 1, transform: [{ scale: selected ? 1.1 : 1 }] }]}>
      <MoodMark mood={mood} size={50} faded={dimmed} />
      <AppText variant="small" color={selected ? 'text' : 'textSecondary'} numberOfLines={1}>
        {Moods[mood].label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
  picker: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.one },
  option: { flex: 1, alignItems: 'center', gap: Spacing.one + 2, paddingVertical: Spacing.one },
});
