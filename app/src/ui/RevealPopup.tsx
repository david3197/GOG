import React from 'react';
import { View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { cardInfoFromId } from '../content/cardContent';
import type { Card as EngineCard } from 'gog-engine';
import type { Layout } from '../layout';
import { useT } from '../store/settings';
import { AppText } from './AppText';
import { Card } from './Card';
import { colors } from '../theme';
import { seatName } from './eventText';
import type { GameUi } from './useGameUi';

/**
 * A private reveal (see your card, peek, take a round, swap and see) shows the card large in the middle
 * of the table, the way the reference does, while the card in the hand stays face down. When the reveal
 * expires the big card disappears and nothing about the hand has changed.
 */
export function RevealPopup({ ui, layout }: { ui: GameUi; layout: Layout }): React.JSX.Element | null {
  const t = useT();
  const list = ui.reveals.filter((r) => r.src !== 'initial' && r.src !== 'eye');
  if (list.length === 0) return null;
  const h = Math.min(layout.safe.h * 0.72, layout.card.h * 3);
  const w = h / 1.4;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: layout.safe.x,
        right: layout.width - layout.safe.x - layout.safe.w,
        top: layout.safe.y,
        bottom: layout.height - layout.safe.y - layout.safe.h,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 12,
        zIndex: 85,
      }}
    >
      {list.map((r) => (
        <Animated.View key={r.id} entering={ZoomIn.duration(260)} exiting={FadeOut.duration(220)} style={{ alignItems: 'center' }}>
          <Card card={{ id: r.cardId, ...cardInfoFromId(r.cardId) } as unknown as EngineCard} width={w} height={h} highlighted />
          {list.length > 1 ? (
            <AppText style={{ marginTop: 4, fontSize: 12, color: colors.text, backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 6 }}>
              {seatName(r.player, t)}
            </AppText>
          ) : null}
        </Animated.View>
      ))}
    </View>
  );
}
