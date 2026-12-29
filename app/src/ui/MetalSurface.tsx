import React from 'react';
import { ImageBackground, View, type StyleProp, type ViewStyle } from 'react-native';
import { radii } from '../theme';

const GOLD = require('../../assets/ui/metal-gold.png');
const YELLOW = require('../../assets/ui/metal-yellow.png');
const PURPLE = require('../../assets/ui/metal-purple.png');

export interface MetalSurfaceProps {
  /** `yellow` is the bright yellow of the printed cards; `gold` is the darker metal used on the table. */
  variant?: 'gold' | 'yellow' | 'purple';
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/**
 * A metallic surface for panels, buttons and chips: a brushed gradient, a bright outer bevel and a dark
 * inner line, so a control reads as metal instead of a flat block of colour.
 */
export function MetalSurface({ variant = 'purple', radius = radii.button, style, children }: MetalSurfaceProps): React.JSX.Element {
  const gold = variant === 'gold';
  const yellow = variant === 'yellow';
  return (
    <ImageBackground
      source={gold ? GOLD : yellow ? YELLOW : PURPLE}
      resizeMode="stretch"
      imageStyle={{ borderRadius: radius }}
      style={[
        {
          borderRadius: radius,
          borderWidth: 1.5,
          borderColor: gold ? '#F8E7AE' : yellow ? '#F6DF8A' : '#7C5FA8',
          overflow: 'hidden',
          backgroundColor: gold ? '#C9A64E' : yellow ? '#F2D14A' : '#3A2A57',
        },
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 1.5,
          top: 1.5,
          right: 1.5,
          bottom: 1.5,
          borderRadius: Math.max(2, radius - 2),
          borderWidth: 1,
          borderColor: gold ? 'rgba(74,52,16,0.55)' : yellow ? 'rgba(150,112,20,0.45)' : 'rgba(239,218,118,0.34)',
        }}
      />
      {children}
    </ImageBackground>
  );
}
