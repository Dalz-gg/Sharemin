/**
 * アプリ全体で使う動きの部品
 * 動きの速さ・はね方をここでそろえて、どの画面でも同じ手ざわりにします。
 * 端末の「視差効果を減らす（動きを減らす）」設定がオンのときは、動きを省きます。
 *
 * ・PressableScale … 押すと少しへこむボタンの土台
 * ・FadeInView     … 表示されるときに、下からふわっと出てくる（index で順番にずらす）
 * ・PopIn          … その場ですっと出てくる（アイコンやバッジ向け。大きさは変えない）
 */
import { type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, StyleSheet, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

/** はね方（押したとき・切り替え） */
export const Spring = { damping: 18, stiffness: 320, mass: 0.6, reduceMotion: ReduceMotion.System } as const;

/** 表示するときの長さ（ミリ秒） */
export const Durations = { fast: 140, normal: 220 } as const;

/** 順番に出すときの 1 つあたりのずれ（多いときは途中で打ち止め） */
const STAGGER = 35;
const MAX_STAGGER_INDEX = 8;

export function staggerDelay(index = 0) {
  return Math.min(Math.max(index, 0), MAX_STAGGER_INDEX) * STAGGER;
}

/** 下から少し上がりながら出てくる */
export function enterUp(index = 0) {
  // 注意：withInitialValues などで形を変えると、Web では終わったあとに位置がずれる（Reanimated の不具合）ので、
  // 用意されている動きをそのまま使う
  return FadeInDown.duration(Durations.normal).delay(staggerDelay(index)).reduceMotion(ReduceMotion.System);
}

/** その場でふわっと出てくる */
export function enterFade(delay = 0) {
  return FadeIn.duration(Durations.normal).delay(delay).reduceMotion(ReduceMotion.System);
}

/** その場でふわっと消える */
export const exitFade = FadeOut.duration(Durations.fast).reduceMotion(ReduceMotion.System);

/** その場ですっと出てくる（以前は大きくなってから縮む動きだったが、もっさりするのでやめた） */
export function enterPop(delay = 0) {
  return FadeIn.duration(Durations.fast).delay(delay).reduceMotion(ReduceMotion.System);
}

// ---------------------------------------------------------------------
// 押すと少しへこむ
// ---------------------------------------------------------------------
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** 押したときの大きさ（1 で変わらない） */
  scaleTo?: number;
  /** 押したときの濃さ（1 で変わらない） */
  dimTo?: number;
};

export function PressableScale({
  style,
  children,
  scaleTo = 0.97,
  dimTo = 1,
  onPressIn,
  onPressOut,
  ...rest
}: PressableScaleProps) {
  const pressed = useSharedValue(0);
  // style に opacity（押せないときに薄くする など）があれば、それを元にする。
  // 動きの opacity が上書きしてしまわないように
  const baseOpacity = StyleSheet.flatten(style)?.opacity ?? 1;
  const animated = useAnimatedStyle(() => {
    const p = pressed.get();
    return {
      transform: [{ scale: 1 - (1 - scaleTo) * p }],
      opacity: baseOpacity * (1 - (1 - dimTo) * p),
    };
  });

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        pressed.set(withSpring(1, Spring));
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        pressed.set(withSpring(0, Spring));
        onPressOut?.(e);
      }}
      style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}

// ---------------------------------------------------------------------
// 表示されるときの動き
// ---------------------------------------------------------------------
/** 下からふわっと出てくる。リストでは index に何番目かを渡すと、順番にずれて出てくる */
export function FadeInView({
  index = 0,
  style,
  children,
}: PropsWithChildren<{ index?: number; style?: StyleProp<ViewStyle> }>) {
  return (
    <Animated.View entering={enterUp(index)} style={style}>
      {children}
    </Animated.View>
  );
}

/** その場ですっと出てくる */
export function PopIn({ delay = 0, style, children }: PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle> }>) {
  return (
    <Animated.View entering={enterPop(delay)} style={style}>
      {children}
    </Animated.View>
  );
}
