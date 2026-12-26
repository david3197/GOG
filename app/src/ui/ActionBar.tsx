import React from 'react';
import { Pressable, View } from 'react-native';
import type { Rect } from '../layout';
import { colors, MIN_TOUCH, radii } from '../theme';
import { AppText } from './AppText';

export interface BarButton {
  key: string;
  label: string;
  onPress(): void;
  kind?: 'primary' | 'normal';
}

export interface ActionBarProps {
  rect: Rect;
  title: string | null;
  instruction: string;
  buttons: BarButton[];
}

export function ActionBar({ rect, title, instruction, buttons }: ActionBarProps): React.JSX.Element {
  return (
    <View
      style={{
        position: 'absolute',
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        backgroundColor: colors.surface,
        borderRadius: radii.button,
        padding: 6,
        // The row sits above the bottom edge with room to spare, so a button never looks cut off.
        paddingBottom: 18,
        justifyContent: 'space-between',
      }}
    >
      <View>
        {title ? (
          <AppText numberOfLines={1} style={{ fontWeight: '800', color: colors.accent, fontSize: 13 }}>
            {title}
          </AppText>
        ) : null}
        <AppText numberOfLines={2} style={{ fontSize: 12, color: colors.text }}>
          {instruction}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {buttons.map((b) => (
          <Pressable
            key={b.key}
            onPress={b.onPress}
            style={{
              minHeight: MIN_TOUCH - 4,
              paddingHorizontal: 14,
              borderRadius: radii.button,
              justifyContent: 'center',
              // A dark button on the dark bar needs an edge of its own to read as a button.
              backgroundColor: b.kind === 'primary' ? colors.accent : colors.surfaceAlt,
              borderWidth: b.kind === 'primary' ? 0 : 1,
              borderColor: colors.cardGold,
            }}
          >
            <AppText
              style={{ fontWeight: '700', fontSize: 13, color: b.kind === 'primary' ? colors.accentText : colors.text }}
            >
              {b.label}
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
