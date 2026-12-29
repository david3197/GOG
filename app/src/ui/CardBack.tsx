import React from 'react';
import { Image, View } from 'react-native';
import { CARD_BACK_ART } from '../content/cardArt';
import { colors, radii } from '../theme';

const SHEEN = require('../../assets/ui/sheen.png');

export interface CardBackProps {
  width: number;
  height: number;
  highlighted?: boolean;
  selectable?: boolean;
  selected?: boolean;
}

/**
 * The printed card back (the gold GOG hexagon on the sunburst) with a metallic finish on top: a light sweep down
 * the card and a bright gold bevel inside the edge, so a face-down card reads as metal rather than a flat print.
 */
export function CardBack({ width, height, highlighted, selectable, selected }: CardBackProps): React.JSX.Element {
  const ring = selected ? colors.selected : highlighted ? colors.highlight : selectable ? colors.selectable : '#C9A64E';
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radii.card,
        borderWidth: selected || highlighted || selectable ? 3 : 1.5,
        borderColor: ring,
        backgroundColor: colors.cardGround,
        overflow: 'hidden',
      }}
    >
      <Image source={CARD_BACK_ART} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      <Image
        source={SHEEN}
        resizeMode="stretch"
        style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, opacity: 0.32 }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 2,
          top: 2,
          right: 2,
          bottom: 2,
          borderRadius: Math.max(2, radii.card - 2),
          borderWidth: 1,
          borderColor: 'rgba(255,240,190,0.55)',
        }}
      />
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '38%', backgroundColor: 'rgba(24,12,44,0.18)' }}
      />
    </View>
  );
}
