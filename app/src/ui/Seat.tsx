import React from 'react';
import { Pressable, View } from 'react-native';
import type { VisibleSlot } from 'gog-engine';
import { handSlotRects } from '../layout';
import type { SeatLayout } from '../layout';
import { colors } from '../theme';
import { AppText } from './AppText';
import { Card } from './Card';
import { CardBack } from './CardBack';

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
  onSlotPress(slot: number): void;
  onSeatPress(): void;
  /** Know more for a face-up card of this seat (only given for the local player's seat). */
  onInfo?: (contentKey: string) => void;
}

export function Seat(props: SeatProps): React.JSX.Element {
  const { layout, hand } = props;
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
          backgroundColor: props.seatSelectable ? colors.selectable : props.isTurn ? colors.accent : 'transparent',
        }}
      >
        <AppText
          numberOfLines={1}
          style={{
            fontSize: 11,
            fontWeight: '700',
            color: props.seatSelectable || props.isTurn ? colors.accentText : colors.text,
          }}
        >
          {props.name} · {props.scoreText}
          {props.readyText ? ` · ${props.readyText}` : ''}
        </AppText>
      </Pressable>
      {slots.map((s, i) => {
        const slot = hand[i] as VisibleSlot;
        const selectable = props.selectableSlots.has(i);
        const selected = props.selectedSlots.has(i);
        const highlighted = props.highlightedSlots.has(i);
        return (
          <Pressable
            key={i}
            onPress={() => props.onSlotPress(i)}
            style={{
              position: 'absolute',
              left: s.rect.x + s.rect.w / 2 - s.cardW / 2,
              top: s.rect.y + s.rect.h / 2 - s.cardH / 2,
              width: s.cardW,
              height: s.cardH,
              transform: [{ rotate: `${s.rotation}deg` }],
            }}
          >
            {slot.hidden ? (
              <CardBack
                width={s.cardW}
                height={s.cardH}
                selectable={selectable}
                selected={selected}
                highlighted={highlighted}
              />
            ) : (
              <Card
                card={slot.card}
                width={s.cardW}
                height={s.cardH}
                selectable={selectable}
                selected={selected}
                highlighted={highlighted}
                onInfo={props.onInfo ? () => props.onInfo?.(slot.card.contentKey) : undefined}
              />
            )}
          </Pressable>
        );
      })}
      {/* Keeps the seat area measurable for debugging layouts. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: a.x, top: a.y, width: a.w, height: a.h }} />
    </>
  );
}
