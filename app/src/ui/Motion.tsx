import React, { useEffect, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { Rect } from '../layout';
import { MOVE_FAR_MS, MOVE_NEAR_MS, moveMs, rectDistance } from './motionConfig';

/**
 * The movement layer. Every card is placed by a rect the layout computes, so a card changing place
 * means its rect changed. This view animates between the two rects instead of jumping, and can start
 * from a different rect on mount, which is how a drawn card travels out of the pile.
 *
 * One curve for every move in the game: ease-out, no overshoot, no linear travel. Duration depends
 * only on the distance (moveMs), so a card inside a hand and a card across the table feel related.
 */
export const EASE = (() => {
  try {
    return Easing.bezier(0.22, 0.61, 0.36, 1);
  } catch {
    return Easing.out(Easing.cubic); // the test mock of the animation library has no bezier
  }
})();
export { MOVE_FAR_MS, MOVE_NEAR_MS, moveMs, rectDistance };

export interface AnimatedRectProps {
  rect: Rect;
  /** Where this view starts on mount, if it should fly in from somewhere (the pile, for example). */
  from?: Rect;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function AnimatedRect({ rect, from, style, children }: AnimatedRectProps): React.JSX.Element {
  const start = from ?? rect;
  const x = useSharedValue(start.x);
  const y = useSharedValue(start.y);
  const w = useSharedValue(start.w);
  const h = useSharedValue(start.h);
  const last = useRef<Rect>(start);

  useEffect(() => {
    const timing = { duration: moveMs(rectDistance(last.current, rect)), easing: EASE };
    last.current = rect;
    x.value = withTiming(rect.x, timing);
    y.value = withTiming(rect.y, timing);
    w.value = withTiming(rect.w, timing);
    h.value = withTiming(rect.h, timing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rect.x, rect.y, rect.w, rect.h]);

  const animated = useAnimatedStyle(() => ({
    left: x.value,
    top: y.value,
    width: w.value,
    height: h.value,
  }));

  return <Animated.View style={[{ position: 'absolute' }, animated, style]}>{children}</Animated.View>;
}
