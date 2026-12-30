import React from 'react';
import { View, useWindowDimensions } from 'react-native';

/** Sunburst like the card back, plus small sparkles. */
export function Rays(): React.JSX.Element {
  const { width, height } = useWindowDimensions();
  const d = Math.hypot(width, height);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {Array.from({ length: 12 }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: width / 2 - d / 2, top: height / 2 - 14, width: d, height: 28, backgroundColor: 'rgba(255,214,90,0.10)', transform: [{ rotate: `${i * 15}deg` }] }} />
      ))}
      {[[8, 22], [88, 16], [14, 76], [82, 80], [30, 40], [68, 62]].map(([x, y], i) => (
        <View key={`s${i}`} style={{ position: 'absolute', left: `${x!}%`, top: `${y!}%`, width: 10, height: 10, backgroundColor: i % 2 ? '#FF8FB1' : '#6FE3D6', opacity: 0.55, transform: [{ rotate: '45deg' }] }} />
      ))}
    </View>
  );
}
