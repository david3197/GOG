import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Action, GameEvent, PlayerView } from 'gog-engine';
import type { GameController } from '../controller/types';
import {
  drawnDecisionOptions,
  findAction,
  instructionFor,
  completeTakeARound,
  pushToken,
  resolveSelection,
  slotToken,
  tokenForPress,
  turnStartOptions,
} from '../selection';
import type { InstructionKey, Token } from '../selection';
import type { TParams, TranslationKey } from '../i18n';
import { seatName } from './eventText';
import { useReveals } from './useReveals';
import type { TimedReveal } from './useReveals';
import type { Reveal } from './eventText';

export type UiMode = 'turn' | 'drawn' | 'command' | 'thief' | 'roundOver' | 'gameOver' | 'waiting';

export interface UiButton {
  key: string;
  label: string;
  kind?: 'primary' | 'normal';
  onPress(): void;
}

export interface GameUi {
  view: PlayerView;
  events: GameEvent[];
  mode: UiMode;
  title: string | null;
  instruction: string;
  buttons: UiButton[];
  /** Per seat: slots that can be tapped now. */
  selectable(seat: number): ReadonlySet<number>;
  selected(seat: number): ReadonlySet<number>;
  highlighted(seat: number): ReadonlySet<number>;
  seatSelectable(seat: number): boolean;
  canDraw: boolean;
  pressDraw(): void;
  pressSlot(seat: number, slot: number): void;
  pressSeat(seat: number): void;
  /** Slot menu (TAKE_DISCARD / MATCH) for the tapped own card, or null. */
  slotMenu: { slot: number; buttons: UiButton[] } | null;
  reveals: TimedReveal[];
  revealText: string | null;
  toast: string | null;
  nextRound: UiButton | null;
  closeSlotMenu(): void;
  /** Direct actions for an own card at turn start (no menu). */
  slotActions(slot: number): { type: string; onPress(): void }[];
}

const EMPTY: ReadonlySet<number> = new Set();

export type Translate = (key: TranslationKey, params?: TParams) => string;

export function useGameUi(
  controller: GameController,
  t: Translate,
  lang: 'ar' | 'en',
  cardLabel: (cardId: string, lang: 'ar' | 'en') => string,
): GameUi {
  const subscribe = useCallback((l: () => void) => controller.subscribe(l), [controller]);
  const getView = useCallback(() => controller.getView(), [controller]);
  const getLegal = useCallback(() => controller.getLegalActions(), [controller]);
  const getEvents = useCallback(() => controller.recentEvents(), [controller]);
  const view = useSyncExternalStore(subscribe, getView);
  const legal = useSyncExternalStore(subscribe, getLegal);
  const events = useSyncExternalStore(subscribe, getEvents);
  const [chosen, setChosen] = useState<Token[]>([]);
  const [menuSlot, setMenuSlot] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // A new snapshot of the game always clears half-finished selections.
  useEffect(() => {
    setChosen([]);
    setMenuSlot(null);
  }, [view]);

  // Temporary highlight of private reveals: each one expires REVEAL_MS after it was added.
  const reveals = useReveals(events);

  const submit = useCallback(
    (action: Action) => {
      const result = controller.submit(action);
      if (!result.ok && __DEV__) {
        setToast(t('dev.error', { error: result.error }));
        setTimeout(() => setToast(null), 3000);
      }
    },
    [controller, t],
  );

  const mode: UiMode = useMemo(() => {
    if (view.phase === 'ROUND_OVER') return 'roundOver';
    if (view.phase === 'GAME_OVER') return 'gameOver';
    if (legal.length === 0) return 'waiting';
    if (view.phase === 'TURN_START') return 'turn';
    if (view.phase === 'DRAWN_DECISION') return 'drawn';
    if (view.phase === 'COMMAND_PENDING') return 'command';
    if (view.phase === 'THIEF_GUESS') return 'thief';
    return 'waiting';
  }, [view.phase, legal]);

  const selectionActions = useMemo(
    () =>
      completeTakeARound(
        legal.filter((a) => a.type === 'RESOLVE_COMMAND' || a.type === 'SWAP_AND_SEE_DECISION' || a.type === 'GUESS_THIEF'),
        view.hands.map((h) => h.length),
      ),
    [legal, view.hands],
  );
  const step = useMemo(() => resolveSelection(selectionActions, chosen), [selectionActions, chosen]);
  const options: Token[] = (mode === 'command' || mode === 'thief') && step.kind === 'choose' ? step.options : [];
  const turn = useMemo(() => turnStartOptions(legal), [legal]);
  const drawn = useMemo(() => drawnDecisionOptions(legal), [legal]);

  const choose = useCallback(
    (token: Token) => {
      const next = pushToken(selectionActions, chosen, token);
      if (!next) return;
      const res = resolveSelection(selectionActions, next);
      if (res.kind === 'done') {
        setChosen([]);
        submit(res.action);
      } else if (res.kind === 'choose') {
        setChosen(next);
      }
    },
    [selectionActions, chosen, submit],
  );

  const pressSlot = useCallback(
    (seat: number, slot: number) => {
      if (mode === 'turn') {
        if (seat === 0 && turn.slotMenus.has(slot)) setMenuSlot(slot);
      } else if (mode === 'drawn') {
        if (seat === 0 && drawn.keepSlots.has(slot)) {
          const res = resolveSelection(
            legal.filter((a) => a.type === 'KEEP_DRAWN'),
            [slotToken(0, slot)],
          );
          if (res.kind === 'done') submit(res.action);
        }
      } else if (mode === 'command' || mode === 'thief') {
        const token = tokenForPress(options, seat, slot);
        if (token) choose(token);
      }
    },
    [mode, turn, drawn, legal, options, choose, submit],
  );

  const pressSeat = useCallback(
    (seat: number) => {
      if (mode !== 'command' && mode !== 'thief') return;
      const token = tokenForPress(options, seat, null);
      if (token) choose(token);
    },
    [mode, options, choose],
  );

  const pressDraw = useCallback(() => {
    const a = findAction(legal, 'DRAW');
    if (mode === 'turn' && a) submit(a);
  }, [legal, mode, submit]);

  const buttons: UiButton[] = [];
  let title: string | null = null;
  let instruction = '';
  if (mode === 'turn') {
    instruction = t('instr.turn');
    const call = findAction(legal, 'CALL_READY');
    if (call) buttons.push({ key: 'call', label: t('action.callReady'), kind: 'primary', onPress: () => submit(call) });
  } else if (mode === 'drawn') {
    instruction = t('instr.drawn');
    const discard = findAction(legal, 'DISCARD_DRAWN');
    if (discard) buttons.push({ key: 'discard', label: t('action.discardDrawn'), onPress: () => submit(discard) });
  } else if (mode === 'command' && view.pending) {
    title = t(`command.${view.pending.command}` as TranslationKey);
    instruction = t(instructionFor(view.pending.command, view.pending.step, chosen) as InstructionKey);
    const skip = findAction(legal, 'SKIP_COMMAND');
    if (skip) buttons.push({ key: 'skip', label: t('action.skip'), onPress: () => submit(skip) });
    if (chosen.length > 0) {
      buttons.push({ key: 'undo', label: t('action.undo'), onPress: () => setChosen((c) => c.slice(0, -1)) });
    }
    if (step.kind === 'done' && chosen.length === 0) {
      // A command that needs no tap at all (SWAP_AND_SEE only shows the actor their cards).
      const only = step.action;
      buttons.push({ key: 'confirm', label: t('action.confirm'), kind: 'primary', onPress: () => submit(only) });
    }
    for (const o of options) {
      if (o.kind === 'mode') {
        buttons.push({ key: o.key, label: t(`mode.${o.value}` as TranslationKey), kind: 'primary', onPress: () => choose(o) });
      } else if (o.kind === 'copy') {
        buttons.push({
          key: o.key,
          label: t(`command.${o.value}` as TranslationKey),
          kind: 'primary',
          onPress: () => choose(o),
        });
      }
    }
  } else if (mode === 'thief') {
    instruction = t('instr.thief');
    const pass = findAction(legal, 'PASS_THIEF');
    if (pass) buttons.push({ key: 'passThief', label: t('action.passThief'), onPress: () => submit(pass) });
  } else if (mode === 'roundOver') {
    instruction = t('instr.roundOver');
  } else if (mode === 'gameOver') {
    instruction = t('instr.gameOver');
  } else {
    instruction = t('instr.waiting', { name: seatName(view.phase === 'THIEF_GUESS' && view.caller !== null ? view.caller : view.currentPlayer, t) });
  }

  const selectable = (seat: number): ReadonlySet<number> => {
    if (mode === 'turn') return seat === 0 ? new Set(turn.slotMenus.keys()) : EMPTY;
    if (mode === 'drawn') return seat === 0 ? drawn.keepSlots : EMPTY;
    const s = new Set<number>();
    for (const o of options) if (o.kind === 'slot' && o.player === seat && o.slot !== undefined) s.add(o.slot);
    return s;
  };
  const selected = (seat: number): ReadonlySet<number> => {
    const s = new Set<number>();
    for (const c of chosen) if (c.kind === 'slot' && c.player === seat && c.slot !== undefined) s.add(c.slot);
    return s;
  };
  const highlighted = (seat: number): ReadonlySet<number> =>
    new Set(reveals.filter((r) => r.player === seat).map((r) => r.slot));

  const nextAction = findAction(legal, 'START_NEXT_ROUND');
  const last = reveals[reveals.length - 1];

  return {
    view,
    events,
    mode,
    title,
    instruction,
    buttons,
    selectable,
    selected,
    highlighted,
    seatSelectable: (seat) => options.some((o) => o.kind === 'player' && o.player === seat),
    canDraw: mode === 'turn' && turn.canDraw,
    pressDraw,
    pressSlot,
    pressSeat,
    slotMenu:
      mode === 'turn' && menuSlot !== null && turn.slotMenus.has(menuSlot)
        ? {
            slot: menuSlot,
            buttons: (turn.slotMenus.get(menuSlot) ?? []).map((a) => ({
              key: a.type,
              label: a.type === 'TAKE_DISCARD' ? t('action.takeDiscard') : t('action.match'),
              kind: 'primary' as const,
              onPress: () => submit(a),
            })),
          }
        : null,
    reveals,
    revealText: last ? t('reveal.card', { card: cardLabel(last.cardId, lang) }) : null,
    toast,
    closeSlotMenu: () => setMenuSlot(null),
    slotActions: (slot) =>
      mode === 'turn' ? (turn.slotMenus.get(slot) ?? []).map((a) => ({ type: a.type, onPress: () => submit(a) })) : [],
    nextRound: nextAction
      ? { key: 'next', label: t('action.nextRound'), kind: 'primary', onPress: () => submit(nextAction) }
      : null,
  };
}
