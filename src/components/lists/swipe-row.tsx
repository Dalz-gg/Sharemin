import { useMemo, useState, type PropsWithChildren } from 'react';
import { Animated, PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** これ以上右にスライドして指を離すと、完了（または戻す） */
const THRESHOLD = 90;

/** 最後にスライドした時刻（スライドの直後のタップで、詳細が開かないようにする） */
let lastSwipeAt = 0;

function markSwiped() {
  lastSwipeAt = Date.now();
}

/** いまスライドし終えたところか */
export function justSwiped(): boolean {
  return Date.now() - lastSwipeAt < 500;
}

/**
 * 右にスライドすると完了にできる行
 * enabled が false のときは、ふつうの行として動きます。
 */
export function SwipeToComplete({
  children,
  enabled,
  done,
  onComplete,
}: PropsWithChildren<{ enabled: boolean; done: boolean; onComplete: () => void }>) {
  const theme = useTheme();
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const [passed, setPassed] = useState(false);
  const responder = useMemo(() => {
    const back = () => {
      setPassed(false);
      Animated.spring(x, { toValue: 0, useNativeDriver: false, bounciness: 6 }).start();
    };
    const horizontal = (dx: number, dy: number) => enabled && dx > 10 && Math.abs(dx) > Math.abs(dy) * 1.5;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => horizontal(g.dx, g.dy),
      onMoveShouldSetPanResponderCapture: (_e, g) => horizontal(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        markSwiped();
        x.setValue(Math.max(0, g.dx));
        setPassed(g.dx > THRESHOLD);
      },
      onPanResponderRelease: (_e, g) => {
        markSwiped();
        if (g.dx > THRESHOLD) {
          Animated.timing(x, { toValue: width || 400, duration: 160, useNativeDriver: false }).start(() => {
            onComplete();
            x.setValue(0);
            setPassed(false);
          });
        } else {
          back();
        }
      },
      onPanResponderTerminate: back,
    });
  }, [enabled, x, width, onComplete]);

  if (!enabled) return <View>{children}</View>;

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={styles.wrap}>
      <View
        style={[styles.behind, { backgroundColor: passed ? theme.primary : theme.primarySoft }]}
        accessible={false}>
        <Icon name={done ? 'arrow-undo-outline' : 'checkmark-circle'} size={22} color={passed ? 'onPrimary' : 'primary'} />
        <AppText variant="label" color={passed ? 'onPrimary' : 'primary'}>
          {done ? '未完了に戻す' : '完了'}
        </AppText>
      </View>
      <Animated.View
        {...responder.panHandlers}
        style={{ transform: [{ translateX: x }], backgroundColor: theme.surface }}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  behind: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
});
