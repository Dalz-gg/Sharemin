/**
 * アプリを起動したときの画面（読み込み中に出すアニメーション）
 *
 * 1. 2 枚のカードが左右から寄ってきて、少し重なる（「シェア」のしるし）
 * 2. 「Sharemin」の文字が 1 文字ずつ、下からすっと出てくる
 * 3. 細い線が引かれ、ひとことが出る
 * 4. 読み込みが終わったら、全体が少し上へ動きながら消えて、アプリが現れる
 *
 * 大きくなって縮む動きは使わない。端末の「動きを減らす」設定がオンなら動きを省く。
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';

const EASE = Easing.out(Easing.cubic);
const WORD = 'Sharemin';
/** 読み込みがすぐ終わっても、ここまでは見せる（ミリ秒） */
const MIN_SHOW = 1300;
const timing = (duration: number) => ({ duration, easing: EASE, reduceMotion: ReduceMotion.System });

/** 下からすっと出てくる（delay ミリ秒あとに） */
function useRise(delay: number, duration = 420, distance = 8) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(delay, withTiming(1, timing(duration)), ReduceMotion.System));
  }, [p, delay, duration]);
  return useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ translateY: (1 - p.get()) * distance }],
  }));
}

/** 横から寄ってくるカード（from は出発する位置のずれ） */
function useSlide(from: number, to: number, rotateFrom: number, rotateTo: number) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(80, withTiming(1, timing(620)), ReduceMotion.System));
  }, [p]);
  return useAnimatedStyle(() => {
    const t = p.get();
    return {
      opacity: Math.min(1, t * 1.6),
      transform: [{ translateX: from + (to - from) * t }, { rotate: `${rotateFrom + (rotateTo - rotateFrom) * t}deg` }],
    };
  });
}

function Letter({ char, index, color, style }: { char: string; index: number; color: string; style: object }) {
  const rise = useRise(360 + index * 45, 380, 10);
  return <Animated.Text style={[style, { color }, rise]}>{char}</Animated.Text>;
}

export function LaunchScreen({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const theme = useTheme();
  const type = useTypography();
  const [minPassed, setMinPassed] = useState(false);

  const left = useSlide(-34, -11, -8, -4);
  const right = useSlide(34, 11, 8, 5);
  const tagline = useRise(820, 420, 6);

  // 線を左から右へ引く
  const line = useSharedValue(0);
  // 消えるとき
  const out = useSharedValue(0);

  useEffect(() => {
    line.set(withDelay(700, withTiming(1, timing(480)), ReduceMotion.System));
    const timer = setTimeout(() => setMinPassed(true), MIN_SHOW);
    return () => clearTimeout(timer);
  }, [line]);

  useEffect(() => {
    if (!ready || !minPassed) return;
    out.set(withTiming(1, timing(320)));
    const timer = setTimeout(onDone, 340);
    return () => clearTimeout(timer);
  }, [ready, minPassed, out, onDone]);

  const lineStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: line.get() }] }));
  const containerStyle = useAnimatedStyle(() => ({ opacity: 1 - out.get() }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -12 * out.get() }] }));

  return (
    <Animated.View
      accessibilityRole="progressbar"
      accessibilityLabel="Sharemin を読み込み中"
      pointerEvents={ready ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: theme.background }, containerStyle]}>
      <Animated.View style={[styles.content, contentStyle]}>
        {/* 2 枚のカードが寄って重なる */}
        <View style={styles.mark}>
          <Animated.View style={[styles.card, { backgroundColor: theme.primary }, left]} />
          <Animated.View
            style={[styles.card, styles.cardFront, { backgroundColor: theme.surface, borderColor: theme.text }, right]}>
            <View style={[styles.cardLine, { backgroundColor: theme.text }]} />
            <View style={[styles.cardLine, styles.cardLineShort, { backgroundColor: theme.textTertiary }]} />
          </Animated.View>
        </View>

        <View style={styles.word}>
          {Array.from(WORD).map((char, i) => (
            <Letter key={i} char={char} index={i} color={theme.text} style={[type.display, styles.letter]} />
          ))}
        </View>

        <View style={styles.lineTrack}>
          <Animated.View style={[styles.line, { backgroundColor: theme.primary }, lineStyle]} />
        </View>

        <Animated.Text style={[type.meta, { color: theme.textSecondary }, tagline]}>SHARE WITH FRIENDS</Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const CARD = 46;

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  content: { alignItems: 'center' },
  mark: { width: CARD * 2, height: CARD + 12, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  card: {
    position: 'absolute',
    width: CARD,
    height: CARD,
    borderRadius: Radius.medium,
    borderCurve: 'continuous',
  },
  cardFront: {
    borderWidth: 1.5,
    padding: 9,
    paddingTop: 13,
    gap: 6,
  },
  cardLine: { height: 3, borderRadius: 2, width: '100%' },
  cardLineShort: { width: '60%' },
  word: { flexDirection: 'row' },
  letter: { fontSize: 34, lineHeight: 44, letterSpacing: 0.5 },
  lineTrack: { width: 72, height: 2, marginTop: 10, marginBottom: 12, overflow: 'hidden' },
  line: { width: '100%', height: '100%', transformOrigin: 'left' },
});
