import React from 'react';
import type { Rect } from '../layout';
import { cardTitle } from '../content/cardContent';
import { useSettings, useT } from '../store/settings';
import { CardInfoView } from './CardInfoView';
import { Sheet, SheetButton } from './Sheets';

export interface CardInfoSheetProps {
  contentKey: string;
  placement: 'bottom' | 'side';
  rect: Rect;
  onClose(): void;
}

/** Know more: a bottom sheet in portrait and a side panel in landscape (placement comes from computeLayout). */
export function CardInfoSheet({ contentKey, placement, rect, onClose }: CardInfoSheetProps): React.JSX.Element {
  const t = useT();
  const lang = useSettings((s) => s.language);
  return (
    <Sheet placement={placement} rect={rect} title={cardTitle(contentKey, lang)}>
      <CardInfoView contentKey={contentKey} />
      <SheetButton label={t('common.close')} onPress={onClose} />
    </Sheet>
  );
}
