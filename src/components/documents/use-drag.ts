/**
 * 指（マウス）で動かすための小さなしくみ
 * View に {...useDrag(...)} を渡すと、押した位置からどれだけ動いたかを知らせます。
 */
import { useRef } from 'react';
import type { GestureResponderEvent, ViewProps } from 'react-native';

type DragOptions = {
  enabled: boolean;
  /** 動かさずに離したとき（タップ）も、押したときから受け取るか */
  claimOnStart?: boolean;
  onStart?: (e: GestureResponderEvent) => void;
  onMove?: (dx: number, dy: number, e: GestureResponderEvent) => void;
  /** 離したとき。cancelled はほかに取られたとき */
  onEnd?: (dx: number, dy: number, cancelled: boolean) => void;
};

export function useDrag({ enabled, claimOnStart = true, onStart, onMove, onEnd }: DragOptions): ViewProps {
  const start = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  if (!enabled) return {};
  return {
    onStartShouldSetResponder: () => claimOnStart,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e) => {
      start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, dx: 0, dy: 0 };
      onStart?.(e);
    },
    onResponderMove: (e) => {
      const s = start.current;
      if (!s) return;
      s.dx = e.nativeEvent.pageX - s.x;
      s.dy = e.nativeEvent.pageY - s.y;
      onMove?.(s.dx, s.dy, e);
    },
    onResponderRelease: (e) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      onEnd?.(e.nativeEvent.pageX - s.x, e.nativeEvent.pageY - s.y, false);
    },
    onResponderTerminate: () => {
      const s = start.current;
      start.current = null;
      onEnd?.(s?.dx ?? 0, s?.dy ?? 0, true);
    },
  };
}
