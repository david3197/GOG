import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DisposableController, GameSetup } from '../controller/types';
import { computeLayout } from '../layout';
import { colors } from '../theme';
import { useSettings, useT } from '../store/settings';
import { Controls } from './Controls';
import { RevealPopup } from './RevealPopup';
import { FLIP_MS } from './motionConfig';
import { play, preloadSounds } from '../audio/player';
import { AppText } from './AppText';
import { Card } from './Card';
import { AnimatedRect } from './Motion';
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
import { revealedFor } from './revealedCards';
import { useGameUi } from './useGameUi';
import type { GameUi } from './useGameUi';
import { RoundFlow } from './round';
import { THROW_MS, Flip, TapZones, FlyLayer, FxLayer, ZoomOverlay, useZoom } from './fx';

export interface GameScreenProps {
  controller: DisposableController;
  setup: GameSetup;
  onPlayAgain(): void;
  onHome(): void;
}

/** No slot is selectable; used when the strong highlight is the one that matters. */
const EMPTY_SLOTS: ReadonlySet<number> = new Set();

export function GameScreen({ controller, onPlayAgain, onHome }: GameScreenProps): React.JSX.Element {
  const t = useT();
  const lang = useSettings((s) => s.language);
  useEffect(() => preloadSounds(), []);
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

  const describe = useCallback((e: (typeof ui.events)[number]) => describeEvent(e, t, lang), [lang]);

  const topDiscard = view.discardPile.length > 0 ? view.discardPile[view.discardPile.length - 1]! : null;
  // Where the top card of the discard pile comes from: the seat that threw it, so the card travels
  // across the table instead of appearing in the pile.
  const discardFrom = useMemo(() => {
    for (let i = ui.events.length - 1; i >= 0; i--) {
      const e = ui.events[i];
      if (e.type === 'CARD_DISCARDED') {
        const seatId = (e.data as { player?: number }).player;
        const seat = layout.seats.find((x) => x.seat === seatId);
        if (seat) return seat.cardsArea;
        break;
      }
    }
    return layout.drawnSpot;
  }, [ui.events, layout]);
  const sheetOpen = ui.mode === 'roundOver' || ui.mode === 'gameOver' || ui.slotMenu !== null || infoKey !== null;
  const showLose = shouldShowLoseMessage(view, learnedKeys.length);
  // The pile changes face only when the thrown card lands.
  const [shownDiscard, setShownDiscard] = useState(topDiscard);
  useEffect(() => {
    const id = setTimeout(() => setShownDiscard(topDiscard), THROW_MS + FLIP_MS);
    return () => clearTimeout(id);
  }, [topDiscard?.id]);
  // Own drawn card turns over on top of the draw pile.
  const spot = ui.mode === 'drawn' ? layout.drawPile : layout.drawnSpot;
  // At the start of a turn the discard card can be taken: tap it, then tap the card of yours it replaces.
  const [takingDiscard, setTakingDiscard] = useState(false);
  const canTakeDiscard = ui.mode === 'turn' && [0, 1, 2, 3].some((i) => ui.slotActions(i).some((a) => a.type === 'TAKE_DISCARD'));
  useEffect(() => {
    if (!canTakeDiscard) setTakingDiscard(false);
  }, [canTakeDiscard]);
  const discardDrawn = ui.mode === 'drawn' ? ui.buttons.find((b) => b.key === 'discard')?.onPress : undefined;

  const onPause = useCallback((v: boolean) => (controller as { setPaused?(v: boolean): void }).setPaused?.(v), [controller]);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    setPicked(null);
    setTakingDiscard(false);
  }, [view]);
  const act = (slot: number, type: string) => ui.slotActions(slot).find((a) => a.type === type)?.onPress();
  const pressOwn = (slot: number) => {
    if (ui.mode !== 'turn') ui.pressSlot(0, slot);
    else if (takingDiscard) act(slot, 'TAKE_DISCARD');
    else setPicked((p) => (p === slot ? null : slot));
  };
  const pressTable = picked !== null ? () => act(picked, 'MATCH') : canTakeDiscard ? () => setTakingDiscard((v) => !v) : undefined;
  const [leaving, setLeaving] = useState(false);
  const called = view.caller !== null && view.phase !== 'ROUND_OVER' && view.phase !== 'GAME_OVER';
  useEffect(() => {
    if (!called) return;
    const id = setTimeout(() => play('call'), 900);
    return () => clearTimeout(id);
  }, [called]);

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
          readyText={view.caller === seat.seat ? 'GOG' : null}
          isTurn={view.phase !== 'ROUND_OVER' && view.phase !== 'GAME_OVER' && view.currentPlayer === seat.seat}
          seatSelectable={ui.seatSelectable(seat.seat)}
          selectableSlots={ui.mode === 'drawn' ? EMPTY_SLOTS : ui.selectable(seat.seat)}
          selectedSlots={seat.seat === 0 && picked !== null ? new Set([picked]) : ui.selected(seat.seat)}
          revealedCards={revealedFor(ui.reveals, seat.seat)}
          highlightedSlots={ui.mode === 'drawn' ? ui.selectable(seat.seat) : ui.highlighted(seat.seat)}
          onSlotPress={(slot) => (seat.seat === 0 ? pressOwn(slot) : ui.pressSlot(seat.seat, slot))}
          onSeatPress={() => ui.pressSeat(seat.seat)}
          onInfo={seat.seat === 0 ? openInfo : undefined}
          dragBounds={layout.safe}
        />
      ))}

      <Pile
        rect={layout.drawPile}
        label={t('game.drawPile')}
        count={view.drawPileCount}
        sideLabel={t('game.cardsLeft', { n: view.drawPileCount })}
        faceDown={view.drawPileCount > 0}
        selectable={ui.canDraw}
        onPress={ui.pressDraw}
      />
      <Pile
        rect={layout.discardPile}
        label={t('game.discardPile')}
        top={shownDiscard}
        selectable={!!discardDrawn || !!pressTable}
        selectedRing={takingDiscard ? colors.groundSelected : undefined}
        testID={takingDiscard ? 'discard-pile-selected' : canTakeDiscard ? 'discard-pile-takeable' : 'discard-pile'}
        onPress={discardDrawn ?? pressTable}
        count={view.discardPile.length}
        onInfo={topDiscard ? () => openInfo(topDiscard.contentKey) : undefined}
      />

      <AnimatedRect rect={spot} from={layout.drawPile} style={{ transform: [{ rotate: view.drawn !== null ? '-14deg' : '0deg' }] }}>
        <Flip side={view.drawn !== null}>
        {view.drawn === null || 'hidden' in view.drawn ? null  : (
          <Pressable onPress={() => (useZoom.getState().show(view.drawn as Parameters<ReturnType<typeof useZoom.getState>['show']>[0]))}>
          <Card
            card={view.drawn}
            width={spot.w}
            height={spot.h}
            highlighted
            onInfo={() => openInfo((view.drawn as { contentKey: string }).contentKey)}
          />
          </Pressable>
        )}
        </Flip>
      </AnimatedRect>

      {ui.mode !== 'turn' ? <TapZones ui={ui} layout={layout} /> : null}
      <RoundFlow ui={ui} layout={layout} frozen={infoKey !== null || leaving} onPause={onPause} />

      <Controls rect={layout.controls} buttons={ui.buttons} />
      <RevealPopup ui={ui} layout={layout} />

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

      <FlyLayer events={ui.events} layout={layout} handSizes={view.hands.map((h) => h.length)} />
      <FxLayer events={ui.events} describe={describe} />
      <ZoomOverlay />

      {called ? (
        <View testID="gog-banner" pointerEvents="none" style={{ position: 'absolute', top: insets.top + 48, alignSelf: 'center', zIndex: 80, backgroundColor: '#E0566B', borderColor: '#fff', borderWidth: 3, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 8 }}>
          <AppText style={{ color: '#fff', fontSize: 18, fontWeight: '900' }}>{lang === 'ar' ? '🔔 GOG — آخر دورة!' : '🔔 GOG — Last turn!'}</AppText>
        </View>
      ) : null}
      <Pressable testID="leave" onPress={() => setLeaving(true)} style={{ position: 'absolute', left: insets.left + 8, top: insets.top + 8, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', zIndex: 98 }}>
        <AppText style={{ fontSize: 18 }}>✕</AppText>
      </Pressable>
      {leaving ? (
        <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 99, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 12, minWidth: 240 }}>
            <AppText style={{ textAlign: 'center', fontSize: 18 }}>Are you sure?</AppText>
            <SheetButton label="Yes" primary onPress={onHome} />
            <SheetButton label="No" onPress={() => setLeaving(false)} />
          </View>
        </View>
      ) : null}

    </View>
  );
}
