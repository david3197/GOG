import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';
import type { Card as EngineCard } from 'gog-engine';
import { cardInfoFromId } from '../content/cardContent';
import { colors } from '../theme';
import { handSlotRects } from '../layout';
import type { computeLayout } from '../layout';
import { AppText } from './AppText';
import { Card } from './Card';
import type { GameUi } from './useGameUi';

const PEEK_SECONDS = 10;
const TURN_SECONDS = 10;

function useCountdown(seconds: number, key: unknown, onEnd: () => void, paused = false): number {
  const stop = useRef(paused);
  stop.current = paused;
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    let n = seconds;
    setLeft(n);
    const id = setInterval(() => {
      if (stop.current) return;
      n -= 1;
      setLeft(Math.max(0, n));
      if (n <= 0) {
        clearInterval(id);
        end.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [seconds, key]);
  return left;
}

const Badge = ({ n }: { n: number }): React.JSX.Element => (
  <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#f5b942', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
    <AppText style={{ fontSize: 13, fontWeight: '700', color: '#222' }}>{n}</AppText>
  </View>
);

/** Start of a round: your two cards large in the middle, a countdown and a Start button. */
function Peek({ cards, onDone }: { cards: EngineCard[]; onDone(): void }): React.JSX.Element {
  const { height } = useWindowDimensions();
  const left = useCountdown(PEEK_SECONDS, cards, onDone);
  const h = height * 0.66;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 95, flexDirection: 'row', direction: 'ltr', gap: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.28)' }}>
      {cards.map((c, i) => (
        <Animated.View key={i} entering={ZoomIn.delay(i * 150).springify()} exiting={ZoomOut}>
          <Card card={c} width={h / 1.4} height={h} />
        </Animated.View>
      ))}
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Badge n={left} />
        <Pressable onPress={onDone} style={{ paddingHorizontal: 22, paddingVertical: 12, borderRadius: 10, backgroundColor: '#2f7fd1' }}>
          <AppText style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Start</AppText>
        </Pressable>
      </View>
    </View>
  );
}

export function RoundFlow({ ui, layout, frozen = false, onPause }: { ui: GameUi; layout: ReturnType<typeof computeLayout>; frozen?: boolean; onPause?(v: boolean): void }): React.JSX.Element | null {
  const { view, mode, buttons } = ui;
  // The two cards shown at the start of a round come from the view's INITIAL_PEEK reveals (round 1 has no
  // event). They are kept here until Start is pressed, because the first bot move clears the view's reveals.
  const [peek, setPeek] = useState<{ key: number; cards: EngineCard[] } | null>(null);
  const [doneKey, setDoneKey] = useState<number | null>(null);
  const initial = view.reveals.filter((r) => r.source === 'INITIAL_PEEK');
  useEffect(() => {
    if (initial.length > 0 && peek?.key !== view.round) {
      setPeek({ key: view.round, cards: initial.map((r) => r.card) });
    }
  }, [initial, peek, view.round]);
  const peeking = !!peek && peek.key === view.round && doneKey !== peek.key && view.phase !== 'ROUND_OVER' && view.phase !== 'GAME_OVER';
  const over = view.phase === 'ROUND_OVER' || view.phase === 'GAME_OVER';
  const left = useCountdown(TURN_SECONDS, `${view.currentPlayer}-${view.phase}-${peeking}`, () => {
    if (peeking) return;
    // Time is up: make the plainest legal move for the human.
    if (mode === 'turn') ui.pressDraw();
    else if (mode === 'drawn') buttons.find((b) => b.key === 'discard')?.onPress();
    else if (mode === 'command') buttons.find((b) => b.key === 'skip')?.onPress();
    else if (mode === 'thief') buttons.find((b) => b.key === 'passThief')?.onPress();
  }, frozen);
  useEffect(() => onPause?.(peeking || frozen), [peeking, frozen, onPause]);
  // علامة على الورقتين (أول مكانين شمال) 5 ثواني بعد ما يتقلبوا
  const [mark, setMark] = useState(false);
  useEffect(() => {
    if (doneKey === null) return;
    setMark(true);
    const id = setTimeout(() => setMark(false), 5000);
    return () => clearTimeout(id);
  }, [doneKey]);
  if (peeking) {
    return <Peek cards={peek.cards} onDone={() => setDoneKey(peek.key)} />;
  }
  const seat = layout.seats.find((s) => s.seat === view.currentPlayer);
  if (over || !seat) return null;
  const me = layout.seats.find((s) => s.seat === 0);
  return (
    <>
    {mark && me ? handSlotRects(me, view.hands[0]?.length ?? 4).slice(0, 2).map((s, i) => (
      <View key={i} pointerEvents="none" style={{ position: 'absolute', left: s.rect.x, top: s.rect.y, width: s.rect.w, height: s.rect.h, borderWidth: 3, borderColor: '#f5b942', borderRadius: 8, alignItems: 'center', justifyContent: 'center', zIndex: 45 }}>
        <AppText style={{ fontSize: 22 }}>👁</AppText>
      </View>
    )) : null}
    <View pointerEvents="none" style={{ position: 'absolute', left: seat.labelRect.x, top: seat.labelRect.y - 6, zIndex: 40 }}>
      <Badge n={left} />
    </View>
    </>
  );
}
