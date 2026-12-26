import React, { useState } from 'react';
import { View } from 'react-native';
import { colors } from '../theme';

/** A plain slider (0 to 1): touch or drag anywhere on the track. No extra dependency. */
export function VolumeSlider({ value, onChange, disabled }: { value: number; onChange(v: number): void; disabled?: boolean }): React.JSX.Element {
  const [width, setWidth] = useState(1);
  const set = (x: number) => onChange(Math.min(1, Math.max(0, x / width)));
  return (
    <View
      // The track always runs left to right, whatever the language direction is.
      style={{ height: 44, justifyContent: 'center', opacity: disabled ? 0.4 : 1, direction: 'ltr' }}
      onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))}
      onStartShouldSetResponder={() => !disabled}
      onMoveShouldSetResponder={() => !disabled}
      onResponderGrant={(e) => set(e.nativeEvent.locationX)}
      onResponderMove={(e) => set(e.nativeEvent.locationX)}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
    >
      <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceAlt }}>
        <View style={{ width: `${Math.round(value * 100)}%`, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />
      </View>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: `${Math.round(value * 100)}%`, marginLeft: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', borderWidth: 2, borderColor: colors.accent }}
      />
    </View>
  );
}
