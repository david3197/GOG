import React from 'react';
import { Pressable, View } from 'react-native';
import type { Rect } from '../layout';
import { MetalSurface } from './MetalSurface';
import { AppText } from './AppText';
import type { UiButton } from './useGameUi';

/**
 * The few buttons the table still needs, with no sentences: the round GOG button (call ready) and small
 * chips for skip, undo, confirm and the command choices. Everything else is done by tapping cards and piles.
 */
export function Controls({ rect, buttons }: { rect: Rect; buttons: UiButton[] }): React.JSX.Element | null {
  const shown = buttons.filter((b) => b.key !== 'discard');
  if (shown.length === 0) return null;
  const call = shown.find((b) => b.key === 'call');
  const chips = shown.filter((b) => b.key !== 'call');
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        zIndex: 60,
      }}
    >
      {chips.map((b) => (
        <Pressable key={b.key} onPress={b.onPress} style={{ borderRadius: 18 }}>
          <MetalSurface
            variant={b.kind === 'primary' ? 'gold' : 'purple'}
            radius={18}
            style={{ minWidth: 84, minHeight: 36, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' }}
          >
            <AppText style={{ fontWeight: '800', fontSize: 13, color: b.kind === 'primary' ? '#2A1A49' : '#F6ECBE' }}>
              {b.label}
            </AppText>
          </MetalSurface>
        </Pressable>
      ))}
      {call ? (
        <Pressable onPress={call.onPress} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
          <MetalSurface variant="gold" radius={32} style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
            <View
              pointerEvents="none"
              style={{ position: 'absolute', left: 6, top: 6, right: 6, bottom: 6, borderRadius: 26, borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)' }}
            />
            <AppText style={{ fontWeight: '900', fontSize: 20, color: '#2A1A49' }}>GOG</AppText>
          </MetalSurface>
        </Pressable>
      ) : null}
    </View>
  );
}
