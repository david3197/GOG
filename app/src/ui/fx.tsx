import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { create } from 'zustand';
import type { Card as EngineCard, GameEvent } from 'gog-engine';
import { cardInfoFromId } from '../content/cardContent';
import { handSlotRects, NOMINAL_HAND } from '../layout';
import { colors } from '../theme';
import { EASE } from './Motion';
import { useSlotHold } from './slotHold';
import { play } from '../audio/player';
import type { SoundName } from '../audio/sounds';
import { FLIP_MS, MOVE_FAR_MS } from './motionConfig';
import { AppText } from './AppText';
import { Card } from './Card';
import { CardBack } from './CardBack';
import type { computeLayout, Rect } from '../layout';
import type { GameUi } from './useGameUi';
type Layout = ReturnType<typeof computeLayout>;

/** The card shown enlarged, or null. */
export const useZoom = create<{ card: EngineCard | null; show(card: EngineCard | null): void }>((set) => ({
  card: null,
  show: (card) => set({ card }),
}));

export function ZoomOverlay(): React.JSX.Element | null {
  const { card, show } = useZoom();
  const { width, height } = useWindowDimensions();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!card) return;
    p.value = 0;
    p.value = withTiming(1, { duration: 280, easing: EASE });
  }, [card, p]);
  useEffect(() => () => show(null), [show]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 2), transform: [{ scale: 0.3 + 0.7 * p.value }] }));
  if (!card) return null;
  const close = () => {
    p.value = withTiming(0, { duration: 200, easing: EASE });
    setTimeout(() => show(null), 200);
  };
  const w = Math.min(width * 0.78, height * 0.5);
  return (
    <Pressable onPress={close} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 90, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={style}>
        <Card card={card} width={w} height={w * 1.4} />
      </Animated.View>
    </Pressable>
  );
}

/**
 * Turns a card over in place with a real 3D flip (rotateY): it turns edge-on, the face changes there,
 * and it turns back. It never plays while a card is travelling; a moving card is flipped after it lands.
 */
export function Flip({ side, children }: { side: boolean; children: React.ReactNode }): React.JSX.Element {
  const ry = useSharedValue(0);
  const [shown, setShown] = useState(side);
  const old = useRef(children);
  if (shown === side) old.current = children;
  useEffect(() => {
    if (shown === side) return;
    const half = FLIP_MS / 2;
    ry.value = withSequence(withTiming(90, { duration: half, easing: EASE }), withTiming(-90, { duration: 0 }), withTiming(0, { duration: half, easing: EASE }));
    const timer = setTimeout(() => setShown(side), half);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, shown]);
  const style = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: `${ry.value}deg` }] }));
  return <Animated.View style={style}>{shown === side ? children : old.current}</Animated.View>;
}

/** Sounds for thrown cards, and a banner that pops (success) or shakes (failure) on a match. */
export function FxLayer({ events, describe }: { events: readonly GameEvent[]; describe(e: GameEvent): string | null }): React.JSX.Element | null {
  const seen = useRef(new Set(events));
  const scale = useSharedValue(0);
  const shake = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const fresh = events.filter((e) => !seen.current.has(e));
    seen.current = new Set(events);
    // One sound per event, at the moment the eye sees it (a thrown card lands MOVE_FAR_MS after the event).
    const later = (name: SoundName, ms: number) => timers.current.push(setTimeout(() => play(name), ms));
    for (const e of fresh) {
      if (e.type === 'READY_CALLED') play('call');
      else if (e.type === 'DRAW_PERFORMED' && (e.data as { player?: number }).player === 0) later('draw', 120);
      else if (e.type === 'ROUND_ENDED') later('round', 700);
      else if (e.type === 'GAME_ENDED') {
        const winners = (e.data as { winners?: number[] }).winners ?? [];
        later(winners.includes(0) ? 'win' : 'lose', 900);
      } else if (
        e.type === 'COMMAND_SEE_OWN' ||
        e.type === 'COMMAND_PEEK' ||
        e.type === 'COMMAND_TAKE_A_ROUND' ||
        e.type === 'COMMAND_SWAP_AND_SEE'
      ) {
        later('command', 200);
      }
    }
    const match = fresh.find((e) => e.type === 'MATCH_SUCCEEDED' || e.type === 'MATCH_FAILED');
    if (!match) {
      return;
    }
    const ok = match.type === 'MATCH_SUCCEEDED';
    if (ok) later('success', MOVE_FAR_MS + 80);
    else play('error');
    // No banner and no text: the sound is what tells you a match worked or failed.
  }, [events]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  return null;
}

type Flight = { id: number; from: Rect; to: Rect; delay: number; ms: number; r0: number; r1: number; face?: EngineCard; flip?: 'show' | 'hide'; hold?: number; sound?: SoundName | null };

/**
 * A card in flight: one eased move from `from` to `to`, nothing else. It does not grow, tilt (beyond the
 * resting tilt of the seat it leaves and the seat it reaches) or turn over on the way. A card that must
 * change face turns over in place once it has landed, with a real 3D flip.
 */
function Flyer({ from, to, delay, ms, r0, r1, face, flip, hold, sound, onDone }: Flight & { onDone(): void }): React.JSX.Element {
  const p = useSharedValue(0);
  const f = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(1, { duration: ms, easing: EASE }));
    // The sound is played when the card lands, which is when the eye expects it; a flip follows it.
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (sound !== null) timers.push(setTimeout(() => play(sound ?? 'place'), delay + ms));
    if (flip) timers.push(setTimeout(() => play('flip'), delay + ms + 60));
    if (flip) f.value = withDelay(delay + ms, withTiming(1, { duration: FLIP_MS, easing: EASE }));
    // A held card (an opponent's drawn card) waits beside its owner until it is used.
    if (hold === undefined) timers.push(setTimeout(onDone, delay + ms + (flip ? FLIP_MS : 0)));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const move = useAnimatedStyle(() => {
    const t = p.value;
    return {
      opacity: t > 0 ? 1 : 0,
      transform: [
        { translateX: (to.x + to.w / 2 - from.x - from.w / 2) * t },
        { translateY: (to.y + to.h / 2 - from.y - from.h / 2) * t },
        { rotate: `${r0 + (r1 - r0) * t}deg` },
      ],
    };
  });
  // Two faces back to back: the first one turns away at 90 degrees, the second turns into view.
  const first = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: `${f.value * 180}deg` }] }));
  const second = useAnimatedStyle(() => ({ transform: [{ perspective: 900 }, { rotateY: `${180 + f.value * 180}deg` }] }));
  const faceUpFirst = flip === 'hide';
  const front = face ? <Card card={face} width={from.w} height={from.h} /> : <CardBack width={from.w} height={from.h} />;
  const back = <CardBack width={from.w} height={from.h} />;
  const hidden = { backfaceVisibility: 'hidden' as const };
  return (
    <Animated.View style={[{ position: 'absolute', left: from.x, top: from.y, width: from.w, height: from.h }, move]}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, hidden, flip ? first : null]}>
        {faceUpFirst ? front : back}
      </Animated.View>
      {flip ? (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, hidden, second]}>
          {faceUpFirst ? back : front}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** Cross-table moves take MOVE_FAR_MS; the flight layer uses the same numbers as the hands and piles. */
const LONG = MOVE_FAR_MS;
export const THROW_MS = MOVE_FAR_MS;

export function FlyLayer({ events, layout, handSizes }: { events: readonly GameEvent[]; layout: Layout; handSizes?: readonly number[] }): React.JSX.Element {
  const hold = useSlotHold((st) => st.hold);
  const seen = useRef(new Set(events));
  const prev = useRef(layout);
  const nextId = useRef(0);
  const [flights, setFlights] = useState<Flight[]>([]);

  useEffect(() => {
    const fresh = events.filter((e) => !seen.current.has(e));
    seen.current = new Set(events);
    const before = prev.current; // a card that just left a hand is only in the old layout
    prev.current = layout;
    if (!fresh.length) return;
    const { w, h } = layout.drawPile;
    const turn = (seat: unknown): number => layout.seats.find((s) => s.seat === seat)?.rotation ?? 0;
    const at = (l: Layout, player: unknown, slot?: unknown): Rect | undefined => {
      const seat = l.seats.find((s) => s.seat === player);
      if (!seat) return undefined;
      const s = typeof slot === 'number' ? handSlotRects(seat, Math.max(slot + 1, NOMINAL_HAND))[slot] : undefined;
      const r = s?.rect ?? seat.cardsArea;
      const cw = s?.cardW ?? w;
      const ch = s?.cardH ?? h;
      return { x: r.x + r.w / 2 - cw / 2, y: r.y + r.h / 2 - ch / 2, w: cw, h: ch };
    };
    // Where a drawn card waits: your own stays on the pile, others sit just inside their hand.
    const park = (player: unknown): Rect => {
      const seat = layout.seats.find((s) => s.seat === player);
      if (!seat || seat.side === 'bottom') return layout.drawPile;
      const r = seat.cardsArea;
      if (seat.side === 'top') return { x: r.x + r.w / 2 - w / 2, y: r.y + r.h + 4, w, h };
      return { x: seat.side === 'left' ? r.x + r.w + 16 : r.x - w - 16, y: r.y + r.h / 2 - h / 2, w, h };
    };
    const added: Flight[] = [];
    const done = new Set<unknown>();
    const fly = (from: Rect | undefined, to: Rect | undefined, o: Partial<Flight> = {}) => {
      if (from && to) added.push({ id: ++nextId.current, from, to, delay: 0, ms: LONG, r0: 0, r1: 0, ...o });
    };
    const faceOf = (id: unknown): EngineCard | undefined =>
      typeof id === 'string' ? ({ id, ...cardInfoFromId(id) } as unknown as EngineCard) : undefined;
    const throwIt = (from: Rect | undefined, player: unknown, id: unknown) =>
      fly(from, layout.discardPile, { ms: THROW_MS, r0: turn(player), face: faceOf(id), flip: 'show' });
    for (const e of fresh) {
      const d = e.data as Record<string, unknown>;
      const p = d.player;
      if (e.type === 'DRAW_PERFORMED' && p !== 0) {
        fly(layout.drawPile, park(p), { r1: turn(p), hold: p as number, sound: 'draw' });
      } else if (e.type === 'CARD_KEPT') {
        done.add(p);
        fly(park(p), at(layout, p, d.slotIndex), { ms: THROW_MS, r0: turn(p), r1: turn(p) });
        if (typeof p === 'number' && typeof d.slotIndex === 'number') hold(p, d.slotIndex, THROW_MS);
      } else if (e.type === 'CARD_DISCARDED') {
        done.add(p);
        const slot = d.reason === 'REPLACED' ? at(before, p, d.slotIndex) : d.reason === 'DISCARDED_DRAWN' ? park(p) : at(before, p);
        throwIt(slot, p, d.cardId);
      } else if (e.type === 'MATCH_SUCCEEDED') {
        throwIt(at(before, p, d.slotIndex), p, d.cardId);
      } else if (e.type === 'DISCARD_TAKEN') {
        fly(layout.discardPile, at(layout, p, d.slotIndex), { r1: turn(p), face: faceOf(d.takenCardId), flip: 'hide', sound: 'take' });
        if (typeof p === 'number' && typeof d.slotIndex === 'number') hold(p, d.slotIndex, THROW_MS + FLIP_MS);
        throwIt(at(before, p, d.slotIndex), p, d.discardedCardId);
      } else if (e.type === 'COMMAND_RESOLVED' && d.command === 'MESS_UP' && typeof d.targetPlayer === 'number') {
        // اللخبطة: كل الورق يتجمع تحت ورقة في النص وبعدين يرجع مكانه
        const t = d.targetPlayer;
        const n = handSizes?.[t] ?? NOMINAL_HAND;
        const area = at(layout, t);
        for (let i = 0; i < n && area; i++) {
          const home = at(layout, t, i)!;
          const mid = { x: area.x + area.w / 2 - home.w / 2, y: area.y + area.h / 2 - home.h / 2, w: home.w, h: home.h };
          hold(t, i, LONG * 2 + 250);
          fly(home, mid, { r0: turn(t), r1: turn(t), sound: i === 0 ? 'place' : null });
          fly(mid, home, { r0: turn(t), r1: turn(t), delay: LONG + 250, sound: i === 0 ? 'place' : null });
        }
      } else if (e.type === 'COMMAND_RESOLVED' && d.command === 'EXCHANGE') {
        const a = at(layout, d.actor, d.ownSlot);
        const b = at(layout, d.targetPlayer, d.targetSlot);
        fly(a, b, { r0: turn(d.actor), r1: turn(d.targetPlayer), sound: 'exchange' });
        fly(b, a, { r0: turn(d.targetPlayer), r1: turn(d.actor), sound: null });
        // Both places stay empty until the two cards have arrived.
        if (typeof d.actor === 'number' && typeof d.ownSlot === 'number') hold(d.actor, d.ownSlot, LONG);
        if (typeof d.targetPlayer === 'number' && typeof d.targetSlot === 'number') hold(d.targetPlayer, d.targetSlot, LONG);
      } else if (e.type === 'COMMAND_RESOLVED' && d.command === 'GIVE_ONLY') {
        fly(at(before, d.actor, d.ownSlot), at(layout, d.targetPlayer), { r0: turn(d.actor), r1: turn(d.targetPlayer), sound: 'exchange' });
        const size = typeof d.targetPlayer === 'number' ? handSizes?.[d.targetPlayer] : undefined;
        if (typeof d.targetPlayer === 'number' && size) hold(d.targetPlayer, size - 1, LONG);
      } else if (e.type === 'MATCH_FAILED' && typeof d.penalty === 'number') {
        // The penalty is points, not cards, but the table shows it as two cards going to the player: only two.
        for (let i = 0; i < 2; i++) fly(layout.drawPile, at(layout, p), { r1: turn(p), delay: 600 + i * 450, sound: 'draw' });
      }
    }
    const restart = fresh.some((e) => e.type === 'ROUND_STARTED');
    setFlights((f) => [...(restart ? [] : f.filter((x) => x.hold === undefined || !done.has(x.hold))), ...added]);
  }, [events, layout]);

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 70 }}>
      {flights.map((f) => (
        <Flyer key={f.id} {...f} onDone={() => setFlights((all) => all.filter((x) => x.id !== f.id))} />
      ))}
    </View>
  );
}

/** Half-card tap targets, as in the video: the half nearest the table swaps, the other throws (match). */
export function TapZones({ ui, layout, takeOnly }: { ui: GameUi; layout: Layout; takeOnly?: boolean }): React.JSX.Element {
  const zones: React.JSX.Element[] = [];
  for (const seat of layout.seats) {
    const selectable = ui.selectable(seat.seat);
    handSlotRects(seat, ui.view.hands[seat.seat]?.length ?? NOMINAL_HAND).forEach((slot, i) => {
      if (!selectable.has(i)) return;
      const actions = ui.slotActions(i);
      const parts =
        ui.mode === 'turn' && takeOnly
          ? actions.filter((a) => a.type === 'TAKE_DISCARD').map((a) => ({ key: a.type, top: false, half: false, icon: '⇅', onPress: a.onPress }))
          : ui.mode === 'turn'
          ? // Your own cards are tappable the moment the turn is yours: a tap on one throws it as a match.
            actions.filter((a) => a.type !== 'TAKE_DISCARD').map((a) => ({ key: a.type, top: false, half: false, icon: '⤒', onPress: a.onPress }))
          : [{ key: 'pick', top: false, half: false, icon: ui.mode === 'drawn' ? '⇅' : '👁', onPress: () => ui.pressSlot(seat.seat, i) }];
      const r = slot.rect;
      for (const part of parts) {
        zones.push(
          <Pressable
            key={`${seat.seat}-${i}-${part.key}`}
            onPress={part.onPress}
            style={({ pressed }) => ({
              position: 'absolute',
              left: r.x,
              width: r.w,
              top: part.half && !part.top ? r.y + r.h / 2 : r.y,
              height: part.half ? r.h / 2 : r.h,
              borderRadius: 8,
              backgroundColor: pressed ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.28)',
              shadowColor: colors.highlight,
              shadowRadius: 10,
              shadowOpacity: 0.9,
              shadowOffset: { width: 0, height: 0 },
              elevation: 6,
              alignItems: 'center',
              justifyContent: 'center',
            })}
          >
            <AppText style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{part.icon}</AppText>
          </Pressable>,
        );
      }
    });
  }
  return <>{zones}</>;
}
