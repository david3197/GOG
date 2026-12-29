import React from 'react';
import { Image, View } from 'react-native';
import type { Card as EngineCard } from 'gog-engine';
import { cardTitle } from '../content/cardContent';
import { cardFace } from '../content/cardArt';
import { colors, radii } from '../theme';
import { useSettings } from '../store/settings';
import { InfoButton } from './InfoButton';

export interface CardProps {
  card: EngineCard;
  width: number;
  height: number;
  highlighted?: boolean;
  selectable?: boolean;
  selected?: boolean;
  /** Draws this ring colour instead of the usual selected / highlighted / selectable one. */
  ringColor?: string;
  /** Shows the Know more button; only pass it for face-up cards the player can see. */
  onInfo?: () => void;
}

/**
 * A card is the printed design itself: David's instruction is that the app show exactly the deck,
 * in the app's language, so the whole face (purple ground, gold frame, hexagon value badge, gold
 * name pill, artwork, tagline) comes from the print file. The ring drawn here is only the
 * selection / highlight state.
 */
export function Card({ card, width, height, highlighted, selectable, selected, ringColor, onInfo }: CardProps): React.JSX.Element {
  const lang = useSettings((s) => s.language);
  const face = cardFace(card.contentKey, lang);
  const ring = ringColor ?? (selected ? colors.selected : highlighted ? colors.highlight : selectable ? colors.selectable : colors.cardGold);
  const ringWidth = ringColor || selected || highlighted || selectable ? 3 : 1.5;
  return (
    <View
      accessibilityLabel={cardTitle(card.contentKey, lang)}
      style={{
        width,
        height,
        borderRadius: radii.card,
        borderWidth: ringWidth,
        borderColor: ring,
        backgroundColor: colors.cardGround,
        overflow: 'hidden',
      }}
    >
      {face ? <Image source={face} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
      {onInfo ? <InfoButton onPress={onInfo} /> : null}
    </View>
  );
}
