import type { Card as EngineCard } from 'gog-engine';
import { cardInfoFromId } from '../content/cardContent';
import type { GameUi } from './useGameUi';

/** The cards a seat is showing right now: its active looks, except the start-of-round peek (own screen). */
export function revealedFor(reveals: GameUi['reveals'], seat: number): ReadonlyMap<number, EngineCard> {
  const m = new Map<number, EngineCard>();
  for (const r of reveals) {
    if (r.player !== seat || r.src === 'initial' || r.src === 'eye') continue;
    m.set(r.slot, { id: r.cardId, ...cardInfoFromId(r.cardId) } as unknown as EngineCard);
  }
  return m;
}
