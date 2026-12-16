import { COMMAND_CARD_VALUE, buildDeck } from "../cards";
import type { Card, PlayerId, PlayerView, VisibleSlot } from "../types";

/** One deck card and how many copies of it are still unseen. */
export interface PoolEntry {
  card: Card;
  count: number;
}

/**
 * The multiset of cards whose position the viewer does not know: the 68-card deck
 * minus every card the viewer can see. It is the draw pile plus all hidden slots.
 */
export interface Pool {
  size: number;
  totalValue: number;
  /** Average value of one unseen card. */
  expectedValue: number;
  /** Variance of the value of one unseen card. */
  variance: number;
  entries: PoolEntry[];
  rankCounts: Map<string, number>;
  idCounts: Map<string, number>;
  /** Unseen copies of the THIEF card (0 or 1 in a valid game). */
  thiefCount: number;
  /** Probability that one particular hidden slot holds the THIEF. */
  thiefPerSlot: number;
}

const DECK: readonly Card[] = buildDeck();
const THIEF_CARD = DECK.find((c) => c.command === "THIEF") as Card;

export function isVisible(slot: VisibleSlot): slot is { hidden: false; card: Card } {
  return slot.hidden === false;
}

/** The card in one of `player`'s slots, or null when the viewer does not know it. */
export function knownCardAt(view: PlayerView, player: PlayerId, slotIndex: number): Card | null {
  const hand = view.hands[player];
  if (!hand) return null;
  const slot = hand[slotIndex];
  if (!slot || slot.hidden) return null;
  return slot.card;
}

/** Value of a card that matches `rankKey` (numbers carry their value, commands 10). */
export function rankKeyValue(rankKey: string): number {
  if (rankKey.startsWith("n:")) {
    const n = Number(rankKey.slice(2));
    return Number.isFinite(n) ? n : 0;
  }
  return COMMAND_CARD_VALUE;
}

/** Builds the unseen pool for this viewer. */
export function unseenPool(view: PlayerView): Pool {
  const idCounts = new Map<string, number>();
  for (const card of DECK) idCounts.set(card.id, (idCounts.get(card.id) ?? 0) + 1);
  const drop = (card: Card): void => {
    const n = idCounts.get(card.id) ?? 0;
    if (n > 0) idCounts.set(card.id, n - 1);
  };
  for (const card of view.discardPile) drop(card);
  for (const hand of view.hands) {
    for (const slot of hand) if (isVisible(slot)) drop(slot.card);
  }
  if (view.drawn !== null && !("hidden" in view.drawn)) drop(view.drawn);

  let size = 0;
  let totalValue = 0;
  let totalSquares = 0;
  let thiefCount = 0;
  const rankCounts = new Map<string, number>();
  const entries: PoolEntry[] = [];
  for (const card of DECK) {
    const count = idCounts.get(card.id) ?? 0;
    if (count === 0) continue;
    entries.push({ card, count });
    size += count;
    totalValue += count * card.value;
    totalSquares += count * card.value * card.value;
    rankCounts.set(card.rankKey, (rankCounts.get(card.rankKey) ?? 0) + count);
    if (card.id === THIEF_CARD.id) thiefCount += count;
  }
  const expected = size > 0 ? totalValue / size : 0;
  const variance = size > 0 ? Math.max(0, totalSquares / size - expected * expected) : 0;
  return {
    size,
    totalValue,
    expectedValue: expected,
    variance,
    entries,
    rankCounts,
    idCounts,
    thiefCount,
    thiefPerSlot: size > 0 ? thiefCount / size : 0,
  };
}

/** Average value of one unseen card. */
export function expectedValue(pool: Pool): number {
  return pool.expectedValue;
}

/** Probability that one particular hidden slot holds a card with this rankKey. */
export function probabilityOfRank(pool: Pool, rankKey: string): number {
  return pool.size > 0 ? (pool.rankCounts.get(rankKey) ?? 0) / pool.size : 0;
}

/** Probability that one particular hidden slot holds the THIEF card. */
export function thiefUnseenProbability(pool: Pool): number {
  return pool.thiefPerSlot;
}

/** Whether the THIEF card is still somewhere the viewer cannot see. */
export function thiefStillUnseen(pool: Pool): boolean {
  return pool.thiefCount > 0;
}

export interface HandEstimate {
  /** Known values plus hidden slots valued at `hiddenValue`. */
  total: number;
  /** Rough variance of that total. */
  variance: number;
  hiddenCount: number;
  knownValue: number;
}

/** Expected hand total for `player`, valuing each hidden slot at `hiddenValue`. */
export function handEstimate(view: PlayerView, player: PlayerId, hiddenValue: number, pool: Pool): HandEstimate {
  const hand = view.hands[player] ?? [];
  let knownValue = 0;
  let hiddenCount = 0;
  for (const slot of hand) {
    if (slot.hidden) hiddenCount += 1;
    else knownValue += slot.card.value;
  }
  return {
    total: knownValue + hiddenCount * hiddenValue,
    variance: hiddenCount * pool.variance,
    hiddenCount,
    knownValue,
  };
}

/** Sum of known values + hidden slots at the unseen-pool average. */
export function estimatedHandTotal(view: PlayerView, player: PlayerId, pool?: Pool): HandEstimate {
  const p = pool ?? unseenPool(view);
  return handEstimate(view, player, p.expectedValue, p);
}

/** Highest value among the cards the viewer knows in `player`'s hand, or null. */
export function worstKnownValue(view: PlayerView, player: PlayerId): number | null {
  const hand = view.hands[player] ?? [];
  let worst: number | null = null;
  for (const slot of hand) {
    if (slot.hidden) continue;
    if (worst === null || slot.card.value > worst) worst = slot.card.value;
  }
  return worst;
}

/** Indexes of the slots the viewer cannot see in `player`'s hand. */
export function hiddenSlots(view: PlayerView, player: PlayerId): number[] {
  const hand = view.hands[player] ?? [];
  const out: number[] = [];
  for (let i = 0; i < hand.length; i++) if ((hand[i] as VisibleSlot).hidden) out.push(i);
  return out;
}
