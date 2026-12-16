import React from 'react';
import { Pressable, View } from 'react-native';
import type { Card as EngineCard } from 'gog-engine';
import type { Rect } from '../layout';
import { colors, radii } from '../theme';
import { AppText } from './AppText';
import { Card } from './Card';
import { CardBack } from './CardBack';

export interface PileProps {
  rect: Rect;
  label: string;
  /** The face-up top card (discard pile), or null. */
  top?: EngineCard | null;
  /** A face-down pile with a count (draw pile). */
  count?: number;
  faceDown?: boolean;
  selectable?: boolean;
  onPress?: () => void;
  /** Know more for the face-up top card. */
  onInfo?: () => void;
}

export function Pile({ rect, label, top, count, faceDown, selectable, onPress, onInfo }: PileProps): React.JSX.Element {
  const empty = !top && !faceDown;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    >
      {top ? (
        <Card card={top} width={rect.w} height={rect.h} selectable={selectable} onInfo={onInfo} />
      ) : faceDown ? (
        <CardBack width={rect.w} height={rect.h} selectable={selectable} />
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
      <View style={{ position: 'absolute', bottom: 2, left: 0, right: 0, alignItems: 'center' }} pointerEvents="none">
        <AppText style={{ fontSize: 10, color: colors.textMuted, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 3 }}>
          {label}
          {count !== undefined && !empty ? ` ${count}` : ''}
        </AppText>
      </View>
    </Pressable>
  );
}
