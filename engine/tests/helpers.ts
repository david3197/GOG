import { expect } from "vitest";
import { applyAction, createGame, getActingPlayer, getLegalActions } from "../src/index";
import type { Action, CommandParams, GameConfig, GameEvent, GameState, PlayerId } from "../src/index";

export const nid = (value: number, copy = 1): string => `n${value}_${copy}`;
export const cid = (command: string, copy = 1): string => `c_${command}_${copy}`;

type HandSpec = (string | [string, PlayerId[]])[];

export interface Arrangement {
  hands?: Record<number, HandSpec>;
  discardTop?: string;
  /** Last element is the top of the draw pile. */
  drawTop?: string | string[];
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function removeFromPiles(s: GameState, id: string): void {
  for (const pile of [s.drawPile, s.discardPile]) {
    const i = pile.indexOf(id);
    if (i >= 0) {
      pile.splice(i, 1);
      return;
    }
  }
  throw new Error(`arrange: card ${id} not found in a pile (is it in an unspecified hand?)`);
}

/** Rearranges a game state for a test while conserving all 68 cards. */
export function arrange(base: GameState, a: Arrangement): GameState {
  const s = clone(base);
  const specified = Object.keys(a.hands ?? {}).map(Number);
  for (const p of specified) {
    for (const slot of s.hands[p]!) s.drawPile.unshift(slot.cardId);
    s.hands[p] = [];
  }
  const parse = (spec: string | [string, PlayerId[]]): [string, PlayerId[]] =>
    typeof spec === "string" ? [spec, []] : spec;
  const drawIds = a.drawTop === undefined ? [] : Array.isArray(a.drawTop) ? a.drawTop : [a.drawTop];
  const handIds = specified.flatMap((p) => (a.hands![p] as HandSpec).map((x) => parse(x)[0]));
  const all = [...handIds, ...(a.discardTop ? [a.discardTop] : []), ...drawIds];
  for (const id of all) removeFromPiles(s, id);
  for (const p of specified) {
    s.hands[p] = (a.hands![p] as HandSpec).map((x) => {
      const [cardId, knownBy] = parse(x);
      return { cardId, knownBy };
    });
  }
  if (a.discardTop) s.discardPile.push(a.discardTop);
  for (const id of drawIds) s.drawPile.push(id);
  return s;
}

export const DEFAULT_HANDS: Record<number, HandSpec> = {
  0: [nid(5), nid(6), nid(7), nid(8)].map((id, i): [string, PlayerId[]] => [id, i < 2 ? [0] : []]),
  1: [nid(1), nid(2), nid(3), nid(4)].map((id, i): [string, PlayerId[]] => [id, i < 2 ? [1] : []]),
  2: [nid(9), nid(10), nid(9, 2), nid(10, 2)].map((id, i): [string, PlayerId[]] => [id, i < 2 ? [2] : []]),
  3: [nid(1, 2), nid(2, 2), nid(3, 2), nid(4, 2)].map((id, i): [string, PlayerId[]] => [id, i < 2 ? [3] : []]),
};

export function baseState(config: Partial<GameConfig> = {}, a: Arrangement = {}): GameState {
  const s = createGame({ playerCount: 3, seed: 7, minTurnsBeforeCall: 0, ...config });
  const hands: Record<number, HandSpec> = {};
  for (let p = 0; p < s.config.playerCount; p++) {
    hands[p] = DEFAULT_HANDS[p]!;
  }
  return arrange(s, { discardTop: nid(5, 2), drawTop: nid(0, 1), ...a, hands: { ...hands, ...(a.hands ?? {}) } });
}

export function act(s: GameState, p: PlayerId, action: Action): { state: GameState; events: GameEvent[] } {
  const r = applyAction(s, p, action);
  if (!r.ok) throw new Error(`Expected action ${JSON.stringify(action)} by ${p} to succeed: ${r.error}`);
  return { state: r.state, events: r.events };
}

export function step(s: GameState, p: PlayerId, action: Action): GameState {
  return act(s, p, action).state;
}

export function expectFail(s: GameState, p: PlayerId, action: Action, fragment?: string): void {
  const before = JSON.stringify(s);
  const r = applyAction(s, p, action);
  expect(r.ok).toBe(false);
  if (!r.ok && fragment) expect(r.error.toLowerCase()).toContain(fragment.toLowerCase());
  expect(JSON.stringify(s)).toBe(before);
}

/** Player 0 draws the given command card (placed on the draw pile) and discards it. */
export function startCommand(command: string, a: Arrangement = {}): GameState {
  const s = baseState({}, { drawTop: cid(command), ...a });
  const drawn = step(s, 0, { type: "DRAW" });
  return step(drawn, 0, { type: "DISCARD_DRAWN" });
}

/** The single player whose action is expected now (throws at ROUND_OVER / GAME_OVER). */
export function actorOf(s: GameState): PlayerId {
  const actor = getActingPlayer(s);
  if (actor === null) throw new Error(`no single acting player in phase ${s.phase}`);
  return actor;
}

/** Simple deterministic strategy: call ready at once, discard whatever is drawn, skip powers. */
export function autoStep(s: GameState): GameState {
  if (s.phase === "ROUND_OVER") return step(s, 0, { type: "START_NEXT_ROUND" });
  const p = actorOf(s);
  switch (s.phase) {
    case "TURN_START":
      return step(s, p, s.caller === null ? { type: "CALL_READY" } : { type: "DRAW" });
    case "DRAWN_DECISION":
      return step(s, p, { type: "DISCARD_DRAWN" });
    case "COMMAND_PENDING":
      return step(s, p, { type: "SKIP_COMMAND" });
    case "THIEF_GUESS":
      return step(s, p, { type: "GUESS_THIEF", suspect: p === 0 ? 1 : 0 });
    default:
      throw new Error("game over");
  }
}

export function play(s: GameState, until: (s: GameState) => boolean, maxSteps = 500): GameState {
  let cur = s;
  for (let i = 0; i < maxSteps && !until(cur); i++) cur = autoStep(cur);
  return cur;
}

export function countCards(s: GameState): number {
  return (
    s.drawPile.length +
    s.discardPile.length +
    s.hands.reduce((n, h) => n + h.length, 0) +
    (s.drawn ? 1 : 0)
  );
}

export function legalAll(s: GameState): Action[] {
  return getLegalActions(s, actorOf(s));
}

export type { CommandParams };
