import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DisposableController, GameSetup } from '../controller/types';
import { computeLayout } from '../layout';
import { colors } from '../theme';
import { useSettings, useT } from '../store/settings';
import { ActionBar } from './ActionBar';
import { AppText } from './AppText';
import { Card } from './Card';
import { CardInfoSheet } from './CardInfoSheet';
import { shouldShowLoseMessage } from './loseMessage';
import { cardVerse } from '../content/cardTexts';
import { useProfile } from '../store/profile';
import { CardBack } from './CardBack';
import { Pile } from './Pile';
import { Scoreboard } from './Scoreboard';
import { Seat } from './Seat';
import { Sheet, SheetButton } from './Sheets';
import { TableSurface } from './Table';
import { cardName, describeEvent, seatName } from './eventText';
import { cardTitle } from '../content/cardContent';
import { useGameUi } from './useGameUi';

export interface GameScreenProps {
  controller: DisposableController;
  setup: GameSetup;
  onPlayAgain(): void;
  onHome(): void;
}

const LOG_LINES = 4;

export function GameScreen({ controller, onPlayAgain, onHome }: GameScreenProps): React.JSX.Element {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ui = useGameUi(controller, t, lang, cardName);
  const { view } = ui;

  // Know more: the open sheet and, per game, the contentKeys the player opened (reset when the controller changes).
  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [learned, setLearned] = useState<{ owner: unknown; keys: string[] }>({ owner: controller, keys: [] });
  const learnedKeys = learned.owner === controller ? learned.keys : [];
  const learnedKey = learnedKeys.length ? learnedKeys[learnedKeys.length - 1]! : null;
  const learnedVerse = learnedKey ? cardVerse(learnedKey) : null;
  const openInfo = useCallback(
    (contentKey: string) => {
      setInfoKey(contentKey);
      setLearned((prev) => {
        const keys = prev.owner === controller ? prev.keys : [];
        return { owner: controller, keys: keys.includes(contentKey) ? keys : [...keys, contentKey] };
      });
      void useProfile.getState().unlock(contentKey);
    },
    [controller],
  );
  const closeInfo = useCallback(() => setInfoKey(null), []);
  const layout = useMemo(
    () =>
      computeLayout({
        width,
        height,
        playerCount: view.config.playerCount,
        safeArea: { top: insets.top, right: insets.right, bottom: insets.bottom, left: insets.left },
      }),
    [width, height, view.config.playerCount, insets.top, insets.right, insets.bottom, insets.left],
  );

  const logLines = useMemo(() => {
    const lines: string[] = [];
    for (let i = ui.events.length - 1; i >= 0 && lines.length < LOG_LINES; i--) {
      const text = describeEvent(ui.events[i]!, t, lang);
      if (text) lines.push(text);
    }
    return lines;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.events, lang]);

  const topDiscard = view.discardPile.length > 0 ? view.discardPile[view.discardPile.length - 1]! : null;
  const sheetOpen = ui.mode === 'roundOver' || ui.mode === 'gameOver' || ui.slotMenu !== null || infoKey !== null;
  const showLose = shouldShowLoseMessage(view, learnedKeys.length);
  const spot = layout.drawnSpot;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <TableSurface layout={layout} />

      {layout.seats.map((seat) => (
        <Seat
          key={seat.seat}
          layout={seat}
          hand={view.hands[seat.seat] ?? []}
          name={seatName(seat.seat, t)}
          scoreText={t('seat.score', { n: view.totals[seat.seat] ?? 0 })}
          readyText={view.caller === seat.seat ? t('seat.ready') : null}
          isTurn={view.phase !== 'ROUND_OVER' && view.phase !== 'GAME_OVER' && view.currentPlayer === seat.seat}
          seatSelectable={ui.seatSelectable(seat.seat)}
          selectableSlots={ui.selectable(seat.seat)}
          selectedSlots={ui.selected(seat.seat)}
          highlightedSlots={ui.highlighted(seat.seat)}
          onSlotPress={(slot) => ui.pressSlot(seat.seat, slot)}
          onSeatPress={() => ui.pressSeat(seat.seat)}
          onInfo={seat.seat === 0 ? openInfo : undefined}
        />
      ))}

      <Pile
        rect={layout.drawPile}
        label={t('game.drawPile')}
        count={view.drawPileCount}
        faceDown={view.drawPileCount > 0}
        selectable={ui.canDraw}
        onPress={ui.pressDraw}
      />
      <Pile
        rect={layout.discardPile}
        label={t('game.discardPile')}
        top={topDiscard}
        count={view.discardPile.length}
        onInfo={topDiscard ? () => openInfo(topDiscard.contentKey) : undefined}
      />

      <View style={{ position: 'absolute', left: spot.x, top: spot.y, width: spot.w, height: spot.h }}>
        {view.drawn === null ? (
          <View
            style={{
              width: spot.w,
              height: spot.h,
              borderRadius: 8,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText style={{ fontSize: 10, color: colors.textMuted }}>{t('game.drawn')}</AppText>
          </View>
        ) : 'hidden' in view.drawn ? (
          <CardBack width={spot.w} height={spot.h} />
        ) : (
          <Card
            card={view.drawn}
            width={spot.w}
            height={spot.h}
            highlighted
            onInfo={() => openInfo((view.drawn as { contentKey: string }).contentKey)}
          />
        )}
      </View>

      <View
        style={{
          position: 'absolute',
          left: layout.infoPanel.x,
          top: layout.infoPanel.y,
          width: layout.infoPanel.w,
          height: layout.infoPanel.h,
          backgroundColor: colors.surface,
          borderRadius: 10,
          padding: 6,
          overflow: 'hidden',
        }}
      >
        <AppText style={{ fontSize: 11, color: colors.accent, fontWeight: '700' }}>
          {t('game.round', { round: view.round, total: view.config.totalRounds })}
        </AppText>
        {ui.revealText ? (
          <AppText style={{ fontSize: 12, color: colors.highlight, fontWeight: '700' }}>{ui.revealText}</AppText>
        ) : null}
        {logLines.map((line, i) => (
          <AppText key={i} numberOfLines={1} style={{ fontSize: 11, color: i === 0 ? colors.text : colors.textMuted }}>
            {line}
          </AppText>
        ))}
      </View>

      <ActionBar rect={layout.actionBar} title={ui.title} instruction={ui.instruction} buttons={ui.buttons} />

      {sheetOpen ? (
        <Pressable
          style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
          onPress={infoKey !== null ? closeInfo : ui.slotMenu ? ui.closeSlotMenu : undefined}
        />
      ) : null}

      {infoKey !== null ? (
        <CardInfoSheet contentKey={infoKey} placement={layout.sheet.placement} rect={layout.sheet.rect} onClose={closeInfo} />
      ) : null}

      {ui.slotMenu ? (
        <Sheet placement={layout.sheet.placement} rect={layout.sheet.rect} title={t('instr.turn')}>
          {ui.slotMenu.buttons.map((b) => (
            <SheetButton key={b.key} label={b.label} primary onPress={b.onPress} />
          ))}
          <SheetButton label={t('common.cancel')} onPress={ui.closeSlotMenu} />
        </Sheet>
      ) : null}

      {ui.mode === 'roundOver' ? (
        <Sheet placement={layout.sheet.placement} rect={layout.sheet.rect} title={t('score.roundOver', { round: view.round })}>
          <Scoreboard view={view} t={t} final={false} />
          {ui.nextRound ? <SheetButton label={ui.nextRound.label} primary onPress={ui.nextRound.onPress} /> : null}
        </Sheet>
      ) : null}

      {ui.mode === 'gameOver' ? (
        <Sheet placement={layout.sheet.placement} rect={layout.sheet.rect} title={t('score.gameOver')}>
          <Scoreboard view={view} t={t} final />
          <AppText testID="learned-line" style={{ color: colors.text, textAlign: 'center', fontSize: 13 }}>
            {learnedKey ? t('game.learned', { card: cardTitle(learnedKey, lang) }) : t('game.learnedNone')}
          </AppText>
          {learnedKey ? (
            <AppText testID="learned-verse" style={{ color: colors.textMuted, textAlign: 'center', fontSize: 12 }}>
              {learnedVerse ?? t('game.learnedNoVerse')}
            </AppText>
          ) : null}
          {showLose ? (
            <AppText testID="lose-message" style={{ color: colors.highlight, textAlign: 'center' }}>
              {t('lose.learned')}
            </AppText>
          ) : null}
          <SheetButton label={t('action.playAgain')} primary onPress={onPlayAgain} />
          <SheetButton label={t('action.home')} onPress={onHome} />
        </Sheet>
      ) : null}

      {ui.toast ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: layout.safe.y + 4,
            left: layout.safe.x + 8,
            right: 8,
            backgroundColor: colors.toast,
            borderRadius: 8,
            padding: 8,
          }}
        >
          <AppText style={{ fontSize: 12 }}>{ui.toast}</AppText>
        </View>
      ) : null}
    </View>
  );
}
