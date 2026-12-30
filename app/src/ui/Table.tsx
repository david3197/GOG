import React from 'react';
import { View } from 'react-native';
import type { Layout } from '../layout';
import { colors } from '../theme';
import { Rays } from './Rays';

/**
 * The table fills the whole screen, as in the reference recording: one flat colour, a darker strip
 * behind the top and bottom hands, and a soft darker edge so the middle of the table reads as the lit part.
 */
export function TableSurface({ layout }: { layout: Layout }): React.JSX.Element {
  const bands = layout.seats.filter((s) => s.side === 'top' || s.side === 'bottom');
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: colors.table }}
    >
      <Rays />
      {bands.map((s) => (
        <View
          key={s.seat}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: s.cardsArea.y + s.cardsArea.h * 0.18,
            height: s.cardsArea.h * 0.64,
            backgroundColor: colors.tableBand,
          }}
        />
      ))}
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          borderWidth: 5,
          borderColor: '#F2D14A',
        }}
      />
    </View>
  );
}
