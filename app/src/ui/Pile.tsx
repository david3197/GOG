import React from 'react';
import { Pressable, View } from 'react-native';
import type { Card as EngineCard } from 'gog-engine';
import type { Rect } from '../layout';
import { colors, radii } from '../theme';
import { AppText } from './AppText';
import { Card } from './Card';
import { CardBack } from './CardBack';
import { AnimatedRect } from './Motion';
import { useZoom } from './fx';

export interface PileProps {
  rect: Rect;
  label: string;
  /** The face-up top card (discard pile), or null. */
  top?: EngineCard | null;
  /** A face-down pile with a count (draw pile). */
  count?: number;
  faceDown?: boolean;
  selectable?: boolean;
  /** Ring colour for a state of its own, e.g. the ground card the player has picked up. */
  selectedRing?: string;
  /** Marker for tests, so a test can find this pile in the DOM. */
  testID?: string;
  onPress?: () => void;
  /** Know more for the face-up top card. */
  onInfo?: () => void;
  /** Where the top card comes from when it lands, so a discarded card travels instead of appearing. */
  from?: Rect;
  /** Text shown beside the pile (the draw pile's "N left"), instead of the overlay label. */
  sideLabel?: string;
}

export function Pile({ rect, label, top, count, faceDown, selectable, selectedRing, testID, onPress, onInfo, from, sideLabel }: PileProps): React.JSX.Element {
  const empty = !top && !faceDown;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    >
      {top ? (
        <AnimatedRect
          key={top.id}
          rect={{ x: 0, y: 0, w: rect.w, h: rect.h }}
          from={
            from
              ? {
                  x: from.x + (from.w - rect.w) / 2 - rect.x,
                  y: from.y + (from.h - rect.h) / 2 - rect.y,
                  w: rect.w,
                  h: rect.h,
                }
              : undefined
          }
        >
          <Pressable onPress={() => (onPress ? onPress() : useZoom.getState().show(top))} onLongPress={() => useZoom.getState().show(top)}>
            <Card card={top} width={rect.w} height={rect.h} selectable={selectable} ringColor={selectedRing} onInfo={onInfo} />
          </Pressable>
        </AnimatedRect>
      ) : faceDown ? (
        <>
          {/* The stack's thickness: two cards peeking out behind the top one, as in the reference. */}
          <View pointerEvents="none" style={{ position: 'absolute', left: -4, top: -4 }}>
            <CardBack width={rect.w} height={rect.h} />
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: -2, top: -2 }}>
            <CardBack width={rect.w} height={rect.h} />
          </View>
          <CardBack width={rect.w} height={rect.h} selectable={selectable} />
        </>
      ) : (
        <View
          style={{
            width: rect.w,
            height: rect.h,
            borderRadius: radii.card,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: colors.border,
          }}
        />
      )}
      {sideLabel ? (
        <View
          style={{ position: 'absolute', left: rect.w + 10, top: 0, bottom: 0, justifyContent: 'center' }}
          pointerEvents="none"
        >
          <AppText style={{ fontSize: 13, color: colors.text, lineHeight: 17 }}>{sideLabel}</AppText>
        </View>
      ) : (
        <View style={{ position: 'absolute', bottom: 2, left: 0, right: 0, alignItems: 'center' }} pointerEvents="none">
          <AppText style={{ fontSize: 10, color: colors.textMuted, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 3 }}>
            {label}
            {count !== undefined && !empty ? ` ${count}` : ''}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}
