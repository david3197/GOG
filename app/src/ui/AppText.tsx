import React from 'react';
import { Text } from 'react-native';
import type { TextProps } from 'react-native';
import { colors, fontSizes } from '../theme';
import { useSettings } from '../store/settings';

/** Text with the right writing direction for the language. Only text is RTL; the geometry never mirrors. */
export function AppText({ style, ...rest }: TextProps): React.JSX.Element {
  const language = useSettings((s) => s.language);
  return (
    <Text
      {...rest}
      style={[
        { color: colors.text, fontSize: fontSizes.body, writingDirection: language === 'ar' ? 'rtl' : 'ltr' },
        style,
      ]}
    />
  );
}
