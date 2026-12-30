import React from 'react';
import { Pressable, View } from 'react-native';
import type { Rect } from '../layout';
import { colors } from '../theme';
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
        <Pressable
          key={b.key}
          onPress={b.onPress}
          style={{
            minWidth: 84,
            minHeight: 36,
            paddingHorizontal: 12,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: b.kind === 'primary' ? colors.accent : colors.surfaceAlt,
            borderWidth: 1,
            borderColor: colors.cardGold,
          }}
        >
          <AppText style={{ fontWeight: '700', fontSize: 13, color: b.kind === 'primary' ? colors.accentText : colors.text }}>
            {b.label}
          </AppText>
        </Pressable>
      ))}
      {call ? (
        <Pressable
          onPress={call.onPress}
          style={({ pressed }) => ({
            width: 64,
            height: 64,
            borderRadius: 32,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accent,
            borderWidth: 3,
            borderColor: '#fff',
            transform: [{ scale: pressed ? 0.94 : 1 }],
          })}
        >
          <AppText style={{ fontWeight: '900', fontSize: 20, color: colors.accentText }}>GOG</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
