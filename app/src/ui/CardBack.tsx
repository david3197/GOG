import React from 'react';
import { Image, View } from 'react-native';
import { CARD_BACK_ART } from '../content/cardArt';
import { colors, radii } from '../theme';

export interface CardBackProps {
  width: number;
  height: number;
  highlighted?: boolean;
  selectable?: boolean;
  selected?: boolean;
}

/** The printed card back: the gold GOG hexagon on the sunburst, straight from the deck's PDF. */
export function CardBack({ width, height, highlighted, selectable, selected }: CardBackProps): React.JSX.Element {
  const ring = selected ? colors.selected : highlighted ? colors.highlight : selectable ? colors.selectable : colors.cardGold;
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
    </View>
  );
}
