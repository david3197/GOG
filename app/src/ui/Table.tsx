import React from 'react';
import { Image, View } from 'react-native';
import type { Layout } from '../layout';

const FELT = require('../../assets/ui/felt.png');

/**
 * The table the game is played on: a deep purple felt with a faint damask weave and a warm light in the middle,
 * a gold hairline rim inside a dark edge, and a darker strip behind the top and bottom hands so they read as
 * resting on the table rather than floating over it.
 */
export function TableSurface({ layout }: { layout: Layout }): React.JSX.Element {
  const bands = layout.seats.filter((s) => s.side === 'top' || s.side === 'bottom');
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      <Image source={FELT} resizeMode="cover" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} />
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: '22%', right: '22%', top: '30%', bottom: '30%', borderRadius: 999, backgroundColor: 'rgba(255,236,186,0.05)' }}
      />
      {bands.map((s) => (
        <View
          key={s.seat}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: s.cardsArea.y + s.cardsArea.h * 0.18,
            height: s.cardsArea.h * 0.64,
            backgroundColor: 'rgba(16,7,28,0.34)',
          }}
        />
      ))}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderWidth: 14, borderColor: 'rgba(0,0,0,0.30)' }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 9, top: 9, right: 9, bottom: 9, borderWidth: 2, borderColor: 'rgba(239,218,118,0.26)', borderRadius: 16 }} />
    </View>
  );
}
