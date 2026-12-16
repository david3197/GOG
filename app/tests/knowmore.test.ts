import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import type { Card as EngineCard, VisibleSlot } from 'gog-engine';
import { getCardTexts } from '../src/content/cardTexts';
import { useSettings } from '../src/store/settings';
import { CardInfoView, commandOfKey } from '../src/ui/CardInfoView';
import { Seat } from '../src/ui/Seat';
import { Card } from '../src/ui/Card';
import { CardBack } from '../src/ui/CardBack';
import { computeLayout, handSlotRects } from '../src/layout';
import { en } from '../src/i18n/en';
import { ar } from '../src/i18n/ar';

const el = React.createElement;
const card = (contentKey: string): EngineCard =>
  ({ id: 'n3_0', kind: 'number', value: 3, contentKey }) as unknown as EngineCard;

describe('Know more', () => {
  beforeEach(() => useSettings.setState({ language: 'ar' }));

  it('shows title, printed text, bullets and no "no details" message when info exists', async () => {
    useSettings.setState({ language: 'en' });
    await render(el(CardInfoView, { contentKey: 'jesus' }));
    const texts = getCardTexts('jesus')!;
    expect(screen.getByText(texts.printedTitle)).toBeTruthy();
    expect(screen.getByText(texts.printedText)).toBeTruthy();
    expect(screen.getByTestId('card-info-art')).toBeTruthy();
    expect(screen.queryByTestId('card-info-none')).toBeNull();
    expect(screen.queryByTestId('card-info-english-notice')).toBeNull();
    expect(screen.getByText(`\u2022 ${texts.info!.bullets[0]}`)).toBeTruthy();
  });

  it('shows "No more details yet" for the Scribes and Pharisees card (info is null)', async () => {
    useSettings.setState({ language: 'en' });
    await render(el(CardInfoView, { contentKey: 'scribes_pharisees' }));
    expect(screen.getByText(en['info.noMore'])).toBeTruthy();
    expect(screen.getByText(en['cmdinfo.MESS_UP'])).toBeTruthy();
  });

  it('shows the English-text notice in Arabic and still the English texts', async () => {
    useSettings.setState({ language: 'ar' });
    await render(el(CardInfoView, { contentKey: 'peter' }));
    expect(screen.getByText(ar['info.englishNotice'])).toBeTruthy();
    expect(screen.getByText(getCardTexts('peter')!.printedTitle)).toBeTruthy();
    expect(screen.getByText(ar['cmdinfo.SEE_OWN'])).toBeTruthy();
  });

  it('has an explanation in both languages for every command card', async () => {
    for (const key of ['peter', 'thomas', 'zacchaeus', 'mary_magdalene', 'mark', 'scribes_pharisees', 'matthew', 'adam_eve', 'paul', 'demas']) {
      const command = commandOfKey(key)!;
      expect(en[`cmdinfo.${command}` as keyof typeof en]).toBeTruthy();
      expect(ar[`cmdinfo.${command}` as keyof typeof ar]).toBeTruthy();
    }
    expect(commandOfKey('jesus')).toBeNull();
  });

  it('puts an i button on face-up cards only, and it calls onInfo without pressing the slot', async () => {
    const layout = computeLayout({ width: 400, height: 800, playerCount: 2, safeArea: { top: 0, right: 0, bottom: 0, left: 0 } });
    const hand: VisibleSlot[] = [
      { hidden: false, card: card('judas') },
      { hidden: true },
      { hidden: true },
      { hidden: false, card: card('mary') },
    ];
    expect(handSlotRects(layout.seats[0]!, hand.length)).toHaveLength(4);
    const onInfo = jest.fn();
    const onSlotPress = jest.fn();
    await render(
      el(Seat, {
        layout: layout.seats[0]!,
        hand,
        name: 'You',
        scoreText: '0',
        readyText: null,
        isTurn: false,
        seatSelectable: false,
        selectableSlots: new Set<number>(),
        selectedSlots: new Set<number>(),
        highlightedSlots: new Set<number>(),
        onSlotPress,
        onSeatPress: () => undefined,
        onInfo,
      }),
    );
    const buttons = screen.getAllByTestId('info-button');
    expect(buttons).toHaveLength(2); // the two face-up cards, never the hidden ones
    await fireEvent.press(buttons[1]!);
    expect(onInfo).toHaveBeenCalledWith('mary');
    expect(onSlotPress).not.toHaveBeenCalled();
  });

  it('a card without onInfo (opponent cards) has no i button', async () => {
    await render(el(Card, { card: card('judas'), width: 60, height: 84 }));
    expect(screen.queryByTestId('info-button')).toBeNull();
  });

  it('a card back has no i button', async () => {
    await render(el(CardBack, { width: 60, height: 84 }));
    expect(screen.queryByTestId('info-button')).toBeNull();
  });

  it('a face-up card with onInfo has one', async () => {
    const onInfo = jest.fn();
    await render(el(Card, { card: card('judas'), width: 60, height: 84, onInfo }));
    await fireEvent.press(screen.getByTestId('info-button'));
    expect(onInfo).toHaveBeenCalledTimes(1);
  });
});
