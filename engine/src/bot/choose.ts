import { nextRandom } from "../rng";
import type { Action, PlayerView } from "../types";
import { buildContext, evaluateAction } from "./evaluate";
import type { BotDecision, BotInput, BotLevel } from "./types";

/** Pacing window per level, in milliseconds. */
const DELAY: Record<BotLevel, [number, number]> = {
  easy: [700, 1600],
  medium: [500, 1300],
  hard: [400, 1100],
};
/** Share of the pacing window used when only one action is legal. */
const SINGLE_FRACTION = 0.4;
/** Chance per decision of playing a random legal action instead of the evaluated one. */
const MISTAKE: Record<BotLevel, number> = { easy: 0.15, medium: 0.05, hard: 0 };
/** Termination guard: call ready once the draw pile is this short. */
const CALL_READY_DRAW_PILE = 8;

function isHiddenMatch(view: PlayerView, action: Action): boolean {
  if (action.type !== "MATCH") return false;
  const slot = view.hands[view.viewer]?.[action.slotIndex];
  return !slot || slot.hidden;
}

function pickMistake(view: PlayerView, legalActions: Action[], level: BotLevel, rand: () => number): Action {
  // Easy never gambles a match on a hidden slot, not even by accident.
  const allowed = level === "easy" ? legalActions.filter((a) => !isHiddenMatch(view, a)) : legalActions;
  const pool = allowed.length > 0 ? allowed : legalActions;
  const index = Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  return pool[index] as Action;
}

/** Scores within this distance of the best score count as a tie. */
const TIE_EPSILON = 1e-9;

/**
 * Picks the best-scoring action. Every action within `TIE_EPSILON` of the best score is a
 * candidate, and one of them is chosen uniformly with the bot's own `rand`, so equal scores
 * no longer always resolve to the first legal action. Same input and rngState, same output.
 */
function pickBest(view: PlayerView, legalActions: Action[], level: BotLevel, rand: () => number): Action {
  const ctx = buildContext(view, level);
  const scores = legalActions.map((candidate) => evaluateAction(ctx, candidate));
  const bestScore = Math.max(...scores);
  const tied = legalActions.filter((_, i) => (scores[i] as number) >= bestScore - TIE_EPSILON);
  const index = Math.min(tied.length - 1, Math.floor(rand() * tied.length));
  return tied[index] as Action;
}

function delayFor(level: BotLevel, single: boolean, rand: () => number): number {
  const [lo, hi] = DELAY[level];
  const top = single ? lo + (hi - lo) * SINGLE_FRACTION : hi;
  return Math.round(lo + rand() * (top - lo));
}

/**
 * Picks one action for one seat. Pure and deterministic: the same input always gives
 * the same output. The returned action is always an element of `legalActions`.
 */
export function chooseBotAction(input: BotInput): BotDecision {
  const { view, legalActions, level } = input;
  if (legalActions.length === 0) throw new Error("chooseBotAction needs at least one legal action");
  let rngState = input.rngState;
  const rand = (): number => {
    const r = nextRandom(rngState);
    rngState = r.state;
    return r.value;
  };
  const single = legalActions.length === 1;
  let action: Action;
  if (single) {
    action = legalActions[0] as Action;
  } else {
    const ready = legalActions.find((a) => a.type === "CALL_READY");
    if (ready && view.drawPileCount <= CALL_READY_DRAW_PILE) {
      action = ready;
    } else if (rand() < MISTAKE[level]) {
      action = pickMistake(view, legalActions, level, rand);
    } else {
      action = pickBest(view, legalActions, level, rand);
    }
  }
  return { action, rngState, suggestedDelayMs: delayFor(level, single, rand) };
}
