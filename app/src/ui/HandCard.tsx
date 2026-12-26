import React, { useEffect } from 'react';
import type { Rect } from '../layout';
import { EASE } from './Motion';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/**
 * One card in a hand. It is the interaction layer: a tap reports a press, a drag lifts the card and
 * follows the finger, and the drop is reported in screen coordinates so the seat can decide which
 * slot it landed on. The card itself only knows about its own motion.
 */
const MOVE_TIMING = { duration: 220, easing: EASE };
const LIFT = 16;
const LIFT_SCALE = 0.06;

export interface HandCardProps {
  rect: Rect;
  /** The area the card may travel in: a dragged card cannot leave the screen. */
  bounds: Rect;
  cardW: number;
  cardH: number;
  rotation: number;
  index: number;
  /** Selected by a tap: the card stays raised so the player can see what they picked. */
  lifted: boolean;
  onPress(index: number): void;
  /** Long press on a face-up card enlarges it. */
  onZoom?(): void;
  /** Reported on release, in screen coordinates, so the seat can hit-test the slots. */
  onDragEnd(x: number, y: number): void;
  children: React.ReactNode;
}

export function HandCard(props: HandCardProps): React.JSX.Element {
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const drag = useSharedValue(0);
  const hold = useSharedValue(0);

  useEffect(() => {
    hold.value = withTiming(props.lifted ? 1 : 0, MOVE_TIMING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.lifted]);

  const pan = Gesture.Pan()
    .minDistance(4)
    .onStart(() => {
      drag.value = withTiming(1, MOVE_TIMING);
    })
    .onUpdate((e) => {
      const b = props.bounds;
      const r = props.rect;
      // Keep the whole card inside the safe area, including the lift it carries while dragged.
      const minX = b.x - r.x;
      const maxX = b.x + b.w - (r.x + r.w);
      const minY = b.y - r.y + LIFT;
      const maxY = b.y + b.h - (r.y + r.h);
      dx.value = Math.min(Math.max(e.translationX, minX), maxX);
      dy.value = Math.min(Math.max(e.translationY, minY), maxY);
    })
    .onEnd(() => {
      // Report where the card itself ended up, in layout coordinates. Screen coordinates from the
      // gesture are not the same space as the layout rects, and mixing them made every drop miss.
      const cx = props.rect.x + dx.value + props.rect.w / 2;
      const cy = props.rect.y + dy.value + props.rect.h / 2;
      dx.value = withTiming(0, MOVE_TIMING);
      dy.value = withTiming(0, MOVE_TIMING);
      drag.value = withTiming(0, MOVE_TIMING);
      runOnJS(props.onDragEnd)(cx, cy);
    })
    .onFinalize(() => {
      drag.value = withTiming(0, MOVE_TIMING);
    });

  const press = useSharedValue(0);
  const long = Gesture.LongPress()
    .minDuration(300)
    .onStart(() => {
      if (props.onZoom) runOnJS(props.onZoom)();
    });
  const tap = Gesture.Tap()
    .maxDuration(280)
    .onBegin(() => {
      press.value = withTiming(1, MOVE_TIMING);
    })
    .onFinalize(() => {
      press.value = withTiming(0, MOVE_TIMING);
    })
    .onEnd(() => {
    runOnJS(props.onPress)(props.index);
  });

  const gesture = Gesture.Exclusive(pan, long, tap);

  const style = useAnimatedStyle(() => {
    const up = Math.max(drag.value, hold.value);
    return {
      transform: [
        { translateX: dx.value },
        { translateY: dy.value - up * LIFT },
        { scale: 1 + up * LIFT_SCALE - press.value * 0.07 },
      ],
      zIndex: up > 0.01 ? 40 : 1,
    };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[
          { position: 'absolute', left: props.rect.x, top: props.rect.y, width: props.cardW, height: props.cardH },
          style,
        ]}
      >
        <Animated.View style={{ flex: 1, transform: [{ rotate: `${props.rotation}deg` }] }}>{props.children}</Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}
