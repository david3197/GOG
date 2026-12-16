import { applyAction, createGame, getActingPlayer, getLegalActions, getPlayerView } from "../src/index";
import { chooseBotAction } from "../src/bot/choose";
import { seedToRngState } from "../src/rng";
import type { Action, GameState, PlayerId, RngState } from "../src/index";
import type { BotLevel } from "../src/bot/types";
import { countCards } from "./helpers";

export const LEVELS: BotLevel[] = ["easy", "medium", "hard"];

/** Every way the three levels can be spread over three seats. */
export const ROTATIONS: BotLevel[][] = [
  ["easy", "medium", "hard"],
  ["medium", "hard", "easy"],
  ["hard", "easy", "medium"],
];

export const MAX_STEPS = 20000;

/** The bot's own PRNG state for one seat, derived from the game seed. */
export function seatRng(seed: number | RngState, seat: number): RngState {
  const base = typeof seed === "number" ? seed >>> 0 : (seed[0] ^ seed[1] ^ seed[2] ^ seed[3]) >>> 0;
  return seedToRngState((base ^ Math.imul(seat + 1, 0x9e3779b9)) >>> 0);
}

export interface BotGameResult {
  state: GameState;
  steps: number;
  decisions: number;
}

/**
 * Plays one complete game with one bot per seat. Throws as soon as a bot returns an
 * action outside `legalActions`, `applyAction` rejects an action, the card count
 * changes, or the step cap is hit.
 */
export function playBotGame(levels: BotLevel[], seed: number | RngState, totalRounds: number): BotGameResult {
  let state = createGame({ playerCount: levels.length as 2 | 3 | 4, totalRounds, seed });
  const rngStates: RngState[] = levels.map((_, seat) => seatRng(seed, seat));
  let steps = 0;
  let decisions = 0;
  while (state.phase !== "GAME_OVER") {
    steps += 1;
    if (steps > MAX_STEPS) throw new Error(`game did not terminate within ${MAX_STEPS} steps (seed ${String(seed)})`);
    const actor = getActingPlayer(state) ?? 0;
    const legal = getLegalActions(state, actor);
    if (legal.length === 0) throw new Error(`no legal action for player ${actor} in phase ${state.phase}`);
    const level = levels[actor] as BotLevel;
    const decision = chooseBotAction({
      view: getPlayerView(state, actor),
      legalActions: legal,
      level,
      rngState: rngStates[actor] as RngState,
    });
    rngStates[actor] = decision.rngState;
    decisions += 1;
    const wanted = JSON.stringify(decision.action);
    if (!legal.some((a) => JSON.stringify(a) === wanted)) {
      throw new Error(`${level} chose an action outside legalActions: ${wanted}`);
    }
    const result = applyAction(state, actor, decision.action);
    if (!result.ok) throw new Error(`${level} action ${wanted} was rejected: ${result.error}`);
    state = result.state;
    const cards = countCards(state);
    if (cards !== 68) throw new Error(`${cards} cards on the table instead of 68`);
  }
  return { state, steps, decisions };
}

export interface Snapshot {
  state: GameState;
  actor: PlayerId;
}

/** Plays games and keeps mid-game states where the acting player has a real choice. */
export function collectSnapshots(count: number, seedBase: number): Snapshot[] {
  const out: Snapshot[] = [];
  for (let game = 0; out.length < count && game < 500; game++) {
    const levels: BotLevel[] = [LEVELS[game % 3]!, LEVELS[(game + 1) % 3]!, LEVELS[(game + 2) % 3]!];
    const seed = seedBase + game * 977;
    let state = createGame({ playerCount: 3, totalRounds: 4, seed });
    const rngStates: RngState[] = levels.map((_, seat) => seatRng(seed, seat));
    let step = 0;
    while (state.phase !== "GAME_OVER" && out.length < count) {
      const actor = getActingPlayer(state) ?? 0;
      const legal = getLegalActions(state, actor);
      if (legal.length > 1 && step > 4) out.push({ state, actor });
      const decision = chooseBotAction({
        view: getPlayerView(state, actor),
        legalActions: legal,
        level: levels[actor] as BotLevel,
        rngState: rngStates[actor] as RngState,
      });
      rngStates[actor] = decision.rngState;
      const result = applyAction(state, actor, decision.action);
      if (!result.ok) throw new Error(`snapshot game rejected an action: ${result.error}`);
      state = result.state;
      step += 1;
    }
  }
  if (out.length < count) throw new Error(`only ${out.length} of ${count} snapshots could be built`);
  return out;
}

export type SwapVariant = "draw-pile" | "two-opponents";

/**
 * Returns a copy of the state with two cards the actor does not know swapped.
 * The actor's view and legal actions must be unchanged.
 */
export function swapUnknownCards(state: GameState, actor: PlayerId, variant: SwapVariant): GameState | null {
  const s = JSON.parse(JSON.stringify(state)) as GameState;
  const hidden: { player: PlayerId; slot: number }[] = [];
  for (let p = 0; p < s.config.playerCount; p++) {
    if (p === actor) continue;
    s.hands[p]!.forEach((slot, index) => {
      if (!slot.knownBy.includes(actor)) hidden.push({ player: p, slot: index });
    });
  }
  if (hidden.length === 0) return null;
  const first = hidden[0] as { player: PlayerId; slot: number };
  if (variant === "draw-pile") {
    if (s.drawPile.length === 0) return null;
    const index = s.drawPile.length - 1;
    const fromPile = s.drawPile[index] as string;
    s.drawPile[index] = s.hands[first.player]![first.slot]!.cardId;
    s.hands[first.player]![first.slot]!.cardId = fromPile;
    return s;
  }
  const second = hidden.find((h) => h.player !== first.player);
  if (!second) return null;
  const a = s.hands[first.player]![first.slot]!;
  const b = s.hands[second.player]![second.slot]!;
  const tmp = a.cardId;
  a.cardId = b.cardId;
  b.cardId = tmp;
  return s;
}

export type { Action };
