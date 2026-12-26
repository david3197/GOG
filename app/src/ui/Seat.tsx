import type { Card as EngineCard } from 'gog-engine';
import React from 'react';
import { Pressable, View } from 'react-native';
import type { VisibleSlot } from 'gog-engine';
import { handSlotRects } from '../layout';
import type { Rect, SeatLayout } from '../layout';
import { colors } from '../theme';
import { AppText } from './AppText';
import { Card } from './Card';
import { CardBack } from './CardBack';
import { AnimatedRect } from './Motion';
import { HandCard } from './HandCard';
import { slotKey, useSlotHold } from './slotHold';
import { Flip, useZoom } from './fx';

/** Used when no drag area is given: a card is then not clamped. */
const NO_BOUNDS: Rect = { x: -1e6, y: -1e6, w: 2e6, h: 2e6 };

export interface SeatProps {
  layout: SeatLayout;
  hand: VisibleSlot[];
  name: string;
  scoreText: string;
  readyText: string | null;
  isTurn: boolean;
  seatSelectable: boolean;
  selectableSlots: ReadonlySet<number>;
  selectedSlots: ReadonlySet<number>;
  highlightedSlots: ReadonlySet<number>;
  /** Cards currently on show (a temporary look). Every other card of a hand is face down. */
  revealedCards?: ReadonlyMap<number, EngineCard>;
  onSlotPress(slot: number): void;
  onSeatPress(): void;
  /** Know more for a face-up card of this seat (only given for the local player's seat). */
  onInfo?: (contentKey: string) => void;
  /** A card was dropped somewhere that cannot take it; the table says what was expected. */
  onInvalidDrop?: () => void;
  /** A card was accepted by a slot: the table can clear any message it was showing. */
  onDropAccepted?: () => void;
  /** The area a dragged card may travel in. Defaults to no clamping, for tests. */
  dragBounds?: Rect;
}

export function Seat(props: SeatProps): React.JSX.Element {
  const { layout, hand } = props;
  const held = useSlotHold((st) => st.hidden);
  const slots = handSlotRects(layout, hand.length);
  const a = layout.area;
  return (
    <>
      <Pressable
        onPress={props.onSeatPress}
        style={{
          position: 'absolute',
          left: layout.labelRect.x,
          top: layout.labelRect.y,
          width: layout.labelRect.w,
          height: layout.labelRect.h,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 9,
          backgroundColor: props.readyText ? colors.accent : props.seatSelectable ? 'rgba(255,255,255,0.28)' : 'transparent',
          borderWidth: props.readyText ? 2 : 0,
          borderColor: '#fff',
        }}
      >
        <AppText
          numberOfLines={1}
          style={{
            fontSize: 13,
            fontWeight: '700',
            color: props.readyText ? colors.accentText : props.isTurn ? colors.highlight : colors.text,
            textShadowColor: props.isTurn ? colors.highlight : 'transparent',
            textShadowRadius: props.isTurn ? 10 : 0,
            textShadowOffset: { width: 0, height: 0 },
          }}
        >
          {props.name} · {props.scoreText}
          {props.readyText ? ` · ${props.readyText}` : ''}
        </AppText>
      </Pressable>
      {slots.map((s, i) => {
        if (held[slotKey(layout.seat, i)]) return null;
        const slot = hand[i] as VisibleSlot;
        const selectable = props.selectableSlots.has(i);
        const selected = props.selectedSlots.has(i);
        const highlighted = props.highlightedSlots.has(i);
        const reveal = slot.hidden ? props.revealedCards?.get(i) : undefined;
        const shown = slot.hidden ? reveal : slot.card;
        const rect = {
          x: s.rect.x + s.rect.w / 2 - s.cardW / 2,
          y: s.rect.y + s.rect.h / 2 - s.cardH / 2,
          w: s.cardW,
          h: s.cardH,
        };
        const face = (
          <Flip side={!shown}>
          {!shown ? (
          <View>
            <CardBack width={s.cardW} height={s.cardH} selectable={false} selected={selected} highlighted={false} />
            {highlighted ? (
              <View
                pointerEvents="none"
                style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.32)', alignItems: 'center', justifyContent: 'center' }}
              >
                <AppText style={{ fontSize: Math.round(s.cardW * 0.4) }}>👁</AppText>
              </View>
            ) : null}
          </View>
        ) : (
          <Card
            card={shown}
            width={s.cardW}
            height={s.cardH}
            selectable={selectable}
            selected={selected}
            highlighted={highlighted}
            onInfo={props.onInfo ? () => props.onInfo?.(shown.contentKey) : undefined}
          />
          )}
          </Flip>
        );
        // The local player's cards are draggable: a drop is hit-tested against the slots, and a slot
        // that cannot take the card sends the card home and tells the table what was expected.
        if (props.layout.seat === 0) {
          return (
            <HandCard
              key={i}
              rect={rect}
              bounds={props.dragBounds ?? NO_BOUNDS}
              cardW={s.cardW}
              cardH={s.cardH}
              rotation={s.rotation}
              index={i}
              lifted={selected}
              onPress={props.onSlotPress}
              onZoom={slot.hidden ? undefined : () => useZoom.getState().show(slot.card)}
              onDragEnd={(x, y) => {
                let target = -1;
                for (let k = 0; k < slots.length; k++) {
                  const r = slots[k]!.rect;
                  if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
                    target = k;
                    break;
                  }
                }
                if (target === i) return;
                // A slot can take a card when it is offered either as selectable or as the strong
                // highlight the draw decision uses; both mean "this card can go here".
                if (target >= 0 && (props.selectableSlots.has(target) || props.highlightedSlots.has(target))) {
                  props.onDropAccepted?.();
                  props.onSlotPress(target);
                  return;
                }
                props.onInvalidDrop?.();
              }}
            >
              {face}
            </HandCard>
          );
        }
        return (
          <AnimatedRect key={i} rect={rect}>
            <Pressable onPress={() => props.onSlotPress(i)} style={{ flex: 1, transform: [{ rotate: `${s.rotation}deg` }] }}>
              {face}
            </Pressable>
          </AnimatedRect>
        );
      })}
      {/* Keeps the seat area measurable for debugging layouts. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: a.x, top: a.y, width: a.w, height: a.h }} />
    </>
  );
}
