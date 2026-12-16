import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { Rect } from '../layout';
import { colors, MIN_TOUCH, radii } from '../theme';
import { AppText } from './AppText';

export interface SheetProps {
  /** Layout.sheet: a bottom sheet in portrait, a side panel in landscape. */
  placement: 'bottom' | 'side';
  rect: Rect;
  title: string;
  children: React.ReactNode;
}

/** A panel positioned by computeLayout. It covers the info panel (side) or the lower part of the table (bottom). */
export function Sheet({ placement, rect, title, children }: SheetProps): React.JSX.Element {
  return (
    <View
      style={{
        position: 'absolute',
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderTopLeftRadius: radii.sheet,
        borderTopRightRadius: radii.sheet,
        borderBottomLeftRadius: placement === 'side' ? radii.sheet : 0,
        borderBottomRightRadius: placement === 'side' ? radii.sheet : 0,
        padding: 12,
      }}
    >
      <AppText style={{ fontSize: 17, fontWeight: '800', marginBottom: 8 }}>{title}</AppText>
      <ScrollView contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>
    </View>
  );
}

export interface SheetButtonProps {
  label: string;
  onPress(): void;
  primary?: boolean;
}

export function SheetButton({ label, onPress, primary }: SheetButtonProps): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      style={{
        minHeight: MIN_TOUCH + 4,
        borderRadius: radii.button,
        backgroundColor: primary ? colors.accent : colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
      }}
    >
      <AppText style={{ fontWeight: '700', color: primary ? colors.accentText : colors.text }}>{label}</AppText>
    </Pressable>
  );
}
