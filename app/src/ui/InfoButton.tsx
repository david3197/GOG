import React from 'react';
import { Pressable } from 'react-native';
import { colors } from '../theme';
import { useT } from '../store/settings';
import { AppText } from './AppText';

/** The small "i" (Know more) button in the top corner of a face-up card. */
export function InfoButton({ onPress }: { onPress(): void }): React.JSX.Element {
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('info.knowMore')}
      testID="info-button"
      style={{
        position: 'absolute',
        top: 2,
        right: 2,
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText style={{ color: colors.accentText, fontSize: 11, fontWeight: '900', writingDirection: 'ltr' }}>i</AppText>
    </Pressable>
  );
}
