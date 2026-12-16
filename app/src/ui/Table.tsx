import React from 'react';
import { View } from 'react-native';
import type { Layout } from '../layout';
import { colors } from '../theme';

/** The dark ellipse behind everything. */
export function TableSurface({ layout }: { layout: Layout }): React.JSX.Element {
  const e = layout.ellipse;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: e.cx - e.rx,
        top: e.cy - e.ry,
        width: e.rx * 2,
        height: e.ry * 2,
        borderRadius: Math.max(e.rx, e.ry),
        backgroundColor: colors.table,
        borderWidth: 4,
        borderColor: colors.tableEdge,
      }}
    />
  );
}
