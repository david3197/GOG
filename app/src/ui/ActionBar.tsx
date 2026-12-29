import React from 'react';
import { Pressable, View } from 'react-native';
import type { Rect } from '../layout';
import { colors, MIN_TOUCH, radii } from '../theme';
import { MetalSurface } from './MetalSurface';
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
    <View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
      <MetalSurface
        radius={radii.button}
        style={{
          flex: 1,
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
          <Pressable key={b.key} onPress={b.onPress} style={{ borderRadius: radii.button }}>
            <MetalSurface
              variant={b.kind === 'primary' ? 'gold' : 'purple'}
              radius={radii.button}
              style={{ minHeight: MIN_TOUCH - 4, paddingHorizontal: 14, justifyContent: 'center' }}
            >
              <AppText style={{ fontWeight: '800', fontSize: 13, color: b.kind === 'primary' ? '#2A1A49' : '#F6ECBE' }}>
                {b.label}
              </AppText>
            </MetalSurface>
          </Pressable>
        ))}
      </View>
      </MetalSurface>
    </View>
  );
}
