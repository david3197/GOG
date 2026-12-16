import { useEffect, useRef, useState } from 'react';
import type { GameEvent } from 'gog-engine';
import { REVEAL_MS } from '../theme';
import { extractReveals } from './eventText';
import type { Reveal } from './eventText';

export type TimedReveal = Reveal & { id: number };

/**
 * Private reveals (peeks, see own, take a round, initial peek) of the human, each visible for exactly REVEAL_MS
 * after it was added. Every reveal has its own timer, so later events never extend or cancel an earlier reveal.
 * Timers are cleared only on unmount.
 */
export function useReveals(events: readonly GameEvent[]): TimedReveal[] {
  const [reveals, setReveals] = useState<TimedReveal[]>([]);
  const processed = useRef(events.length);
  const nextId = useRef(0);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    if (events.length < processed.current) processed.current = 0;
    const fresh = extractReveals(events.slice(processed.current));
    processed.current = events.length;
    if (fresh.length === 0) return;
    const withIds = fresh.map((r) => ({ ...r, id: ++nextId.current }));
    setReveals((prev) => [...prev, ...withIds]);
    for (const reveal of withIds) {
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        setReveals((prev) => prev.filter((r) => r.id !== reveal.id));
      }, REVEAL_MS);
      timers.current.add(timer);
    }
  }, [events]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return reveals;
}
