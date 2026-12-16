/**
 * 日記の気分スタンプ（顔のマーク）
 * 絵文字は使わず、Ionicons の outline と同じ線の太さ・丸い線端で描いています。
 */
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { mix, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Moods, MoodOrder, type MoodKey } from '@/lib/documents';
import { useAppTheme } from '@/lib/theme-context';

import { AppText } from './ui';

/** 気分の色（ダークのときは少し明るくして読みやすくする） */
export function useMoodColor(mood: MoodKey): string {
  const { scheme } = useAppTheme();
  const color = Moods[mood].color;
  return scheme === 'dark' ? mix(color, '#FFFFFF', 0.22) : color;
}

/** 顔の中身（目と口）。24×24 の枠で描く */
function Face({ mood, color }: { mood: MoodKey; color: string }) {
  const line = { stroke: color, strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const dotEyes = (
    <>
      <Circle cx={9} cy={10} r={1.15} fill={color} />
      <Circle cx={15} cy={10} r={1.15} fill={color} />
    </>
  );
  switch (mood) {
    case 'great':
      return (
        <>
          <Path d="M7.7 10.4 Q9 8.6 10.3 10.4" {...line} />
          <Path d="M13.7 10.4 Q15 8.6 16.3 10.4" {...line} />
          <Path d="M7.8 13.4 H16.2 Q15.6 17.4 12 17.4 Q8.4 17.4 7.8 13.4 Z" {...line} />
        </>
      );
    case 'good':
      return (
        <>
          {dotEyes}
          <Path d="M8.6 14 Q12 17.3 15.4 14" {...line} />
        </>
      );
    case 'okay':
      return (
        <>
          {dotEyes}
          <Path d="M9 15.2 H15" {...line} />
        </>
      );
    case 'tired':
      return (
        <>
          <Path d="M7.7 9.8 Q9 11.3 10.3 9.8" {...line} />
          <Path d="M13.7 9.8 Q15 11.3 16.3 9.8" {...line} />
          <Path d="M9.2 15.6 Q10.6 14.4 12 15.6 Q13.4 16.8 14.8 15.6" {...line} />
        </>
      );
    case 'sad':
      return (
        <>
          {dotEyes}
          <Path d="M8.6 16.2 Q12 12.9 15.4 16.2" {...line} />
        </>
      );
  }
}

/** 気分の顔マーク（線だけ） */
export function MoodMark({ mood, size = 24, color }: { mood: MoodKey; size?: number; color?: string }) {
  const tone = useMoodColor(mood);
  const stroke = color ?? tone;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel={Moods[mood].label}>
      <Circle cx={12} cy={12} r={9.6} stroke={stroke} strokeWidth={1.6} fill="none" />
      <Face mood={mood} color={stroke} />
    </Svg>
  );
}

/** うすい色の丸の中に顔マークを置く（一覧などで使う） */
export function MoodBadge({ mood, size = 40 }: { mood: MoodKey; size?: number }) {
  const tone = useMoodColor(mood);
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: `${tone}24` },
      ]}>
      <MoodMark mood={mood} size={size * 0.66} />
    </View>
  );
}

/** 気分がまだないときの丸（点線） */
export function MoodPlaceholder({ size = 40, highlight }: { size?: number; highlight?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.badge,
        styles.placeholder,
        { width: size, height: size, borderRadius: size / 2, borderColor: highlight ? theme.primary : theme.border },
      ]}
    />
  );
}

/** 気分を選ぶ（5 つの顔を横に並べる）。同じものをもう一度押すと選択を外す */
export function MoodPicker({ value, onChange }: { value: MoodKey | null; onChange: (mood: MoodKey | null) => void }) {
  return (
    <View style={styles.picker}>
      {MoodOrder.map((mood) => (
        <MoodOption key={mood} mood={mood} selected={value === mood} onPress={() => onChange(value === mood ? null : mood)} />
      ))}
    </View>
  );
}

function MoodOption({ mood, selected, onPress }: { mood: MoodKey; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const tone = useMoodColor(mood);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={Moods[mood].label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: selected ? `${tone}24` : theme.surface,
          borderColor: selected ? tone : theme.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}>
      <MoodMark mood={mood} size={32} color={selected ? tone : theme.textTertiary} />
      <AppText variant="small" numberOfLines={1} style={{ color: selected ? tone : theme.textSecondary }}>
        {Moods[mood].label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
  placeholder: { borderWidth: 1.5, borderStyle: 'dashed' },
  picker: { flexDirection: 'row', gap: Spacing.two },
  option: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: 2,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
});
