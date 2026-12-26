jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Reanimated only matters on a device. In tests the movement layer is a plain view at its target
// rect, so a test can assert where a card ends up without waiting for a spring.
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  const AnimatedView = React.forwardRef((props, ref) => React.createElement(View, { ...props, ref }));
  const Animated = { View: AnimatedView, createAnimatedComponent: (C) => C };
  return {
    __esModule: true,
    default: Animated,
    useSharedValue: (v) => ({ value: v }),
    useAnimatedStyle: (fn) => fn(),
    useDerivedValue: (fn) => ({ value: fn() }),
    withSpring: (v) => v,
    withTiming: (v) => v,
    withDelay: (_d, v) => v,
    runOnJS: (fn) => fn,
    Easing: { linear: (t) => t, ease: (t) => t },
  };
});

// The gesture layer is native too: in tests a card is a plain view that reports taps.
jest.mock('react-native-gesture-handler', () => {
  const chain = () => {
    const o = {};
    for (const k of ['minDistance', 'onStart', 'onUpdate', 'onEnd', 'onFinalize', 'enabled', 'runOnJS', 'simultaneousWithExternalGesture']) {
      o[k] = () => o;
    }
    return o;
  };
  return {
    GestureHandlerRootView: (props) => props.children,
    GestureDetector: (props) => props.children,
    Gesture: { Pan: chain, Tap: chain, Exclusive: chain, Race: chain, Simultaneous: chain },
  };
});
