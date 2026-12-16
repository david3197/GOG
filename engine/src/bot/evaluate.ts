import type { Action, CommandParams, CopyableParams, PlayerId, PlayerView } from "../types";
import {
  handEstimate,
  hiddenSlots,
  knownCardAt,
  probabilityOfRank,
  rankKeyValue,
  unseenPool,
  worstKnownValue,
  type HandEstimate,
  type Pool,
} from "./estimate";
import type { BotLevel } from "./types";

/** Score that means "never choose this". */
const NEVER = -1e6;
/** How much a failed level gate subtracts, so the action loses to almost anything else. */
const GATE = 6;
/** How far ahead CALL_READY has to look once the level's own condition holds. */
const CALL_BONUS = 1000;
/** Rough value of resolving a command power, used when a drawn command is discarded. */
const POWER_BONUS = 1.5;
/** Points a rival is expected to shed during their final turn. */
const TURN_IMPROVEMENT = 5.5;
/** Extra uncertainty of a rival's final total (one more turn, unknown draw). */
const TURN_SIGMA = 3;
/** Easy values every hidden card at this fixed number. */
const EASY_HIDDEN_VALUE = 8;

export interface EvalContext {
  view: PlayerView;
  level: BotLevel;
  pool: Pool;
  me: PlayerId;
  myEstimate: HandEstimate;
  myTotal: number;
  rivalEstimates: HandEstimate[];
  lowestRival: number;
  /** Lowest estimated rival total after their final turn. */
  bestRivalFinal: number;
  leader: PlayerId;
  myHiddenValue: number;
  rivalHiddenValue: number;
  penalty: number;
}

function gate(ok: boolean, score: number): number {
  return ok ? score : score - GATE;
}

/** Builds the shared estimates one decision needs. */
export function buildContext(view: PlayerView, level: BotLevel): EvalContext {
  const pool = unseenPool(view);
  const hiddenValue = level === "easy" ? EASY_HIDDEN_VALUE : pool.expectedValue;
  const n = view.config.playerCount;
  const estimates: HandEstimate[] = [];
  for (let p = 0; p < n; p++) estimates.push(handEstimate(view, p, hiddenValue, pool));
  const myEstimate = estimates[view.viewer] as HandEstimate;
  const rivalEstimates: HandEstimate[] = [];
  let leader = -1;
  let lowestRival = Infinity;
  for (let p = 0; p < n; p++) {
    if (p === view.viewer) continue;
    const est = estimates[p] as HandEstimate;
    rivalEstimates.push(est);
    if (est.total < lowestRival) {
      lowestRival = est.total;
      leader = p;
    }
  }
  return {
    view,
    level,
    pool,
    me: view.viewer,
    myEstimate,
    myTotal: myEstimate.total,
    rivalEstimates,
    lowestRival,
    bestRivalFinal: lowestRival - TURN_IMPROVEMENT,
    leader,
    myHiddenValue: hiddenValue,
    rivalHiddenValue: hiddenValue,
    penalty: view.config.failedMatchPenalty,
  };
}

/** Standard normal CDF (Abramowitz-Stegun 7.1.26). */
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

/** Probability that the viewer's final total beats every rival's final total. */
function winProbability(ctx: EvalContext): number {
  let p = 1;
  for (const est of ctx.rivalEstimates) {
    const sigma = Math.sqrt(est.variance + TURN_SIGMA * TURN_SIGMA);
    p *= normalCdf((est.total - TURN_IMPROVEMENT - ctx.myTotal) / sigma);
  }
  return p;
}

function slotValue(ctx: EvalContext, slotIndex: number): number {
  const card = knownCardAt(ctx.view, ctx.me, slotIndex);
  return card ? card.value : ctx.myHiddenValue;
}

function opponentSlotValue(ctx: EvalContext, player: PlayerId, slotIndex: number): number {
  const card = knownCardAt(ctx.view, player, slotIndex);
  return card ? card.value : ctx.rivalHiddenValue;
}

function topDiscard(ctx: EvalContext) {
  const pile = ctx.view.discardPile;
  return pile.length > 0 ? pile[pile.length - 1] : null;
}

function infoValue(level: BotLevel): number {
  return level === "easy" ? 1 : level === "medium" ? 1.2 : 1.5;
}

// ---- Turn actions ------------------------------------------------------------

function scoreDraw(ctx: EvalContext): number {
  if (ctx.pool.size === 0) return 0;
  const hand = ctx.view.hands[ctx.me] ?? [];
  const worst = ctx.level === "easy" ? worstKnownValue(ctx.view, ctx.me) : null;
  let sum = 0;
  for (const entry of ctx.pool.entries) {
    const card = entry.card;
    let best = 0;
    if (card.kind === "command") {
      best = card.command === "THIEF" ? 0 : POWER_BONUS;
    } else {
      for (let s = 0; s < hand.length; s++) {
        if (worst !== null && worst - card.value < 3) continue;
        best = Math.max(best, slotValue(ctx, s) - card.value);
      }
    }
    sum += entry.count * best;
  }
  return sum / ctx.pool.size;
}

function scoreKeepDrawn(ctx: EvalContext, slotIndex: number): number {
  const drawn = ctx.view.drawn;
  if (!drawn || "hidden" in drawn) return NEVER;
  if (drawn.kind === "command") return NEVER; // a command is worth its power, never its 10 points
  const gain = slotValue(ctx, slotIndex) - drawn.value;
  if (ctx.level === "easy") {
    const worst = worstKnownValue(ctx.view, ctx.me);
    return gate(worst === null || worst - drawn.value >= 3, gain);
  }
  if (ctx.level === "medium") return gate(gain >= 2, gain);
  return gain;
}

function scoreDiscardDrawn(ctx: EvalContext): number {
  const drawn = ctx.view.drawn;
  if (!drawn || "hidden" in drawn) return 0;
  return drawn.kind === "command" && drawn.command !== "THIEF" ? POWER_BONUS : 0;
}

function scoreTakeDiscard(ctx: EvalContext, slotIndex: number): number {
  const top = topDiscard(ctx);
  if (!top) return NEVER;
  const gain = slotValue(ctx, slotIndex) - top.value;
  if (ctx.level === "easy") {
    const worst = worstKnownValue(ctx.view, ctx.me);
    return gate(worst === null || worst - top.value >= 4, gain);
  }
  if (ctx.level === "medium") return gate(gain >= 2, gain);
  return gain;
}

function scoreMatch(ctx: EvalContext, slotIndex: number): number {
  const top = topDiscard(ctx);
  if (!top) return NEVER;
  const card = knownCardAt(ctx.view, ctx.me, slotIndex);
  if (!card) {
    if (ctx.level !== "hard") return NEVER; // easy and medium never gamble a match on a hidden slot
    const p = probabilityOfRank(ctx.pool, top.rankKey);
    const ev = p * rankKeyValue(top.rankKey) - (1 - p) * (ctx.penalty + ctx.pool.expectedValue);
    return ev > 0 ? ev : NEVER;
  }
  if (card.rankKey !== top.rankKey) return NEVER;
  if (card.value < 1) return 0; // matching away a 0 or the -1 is not worth a turn
  return card.value;
}

function scoreCallReady(ctx: EvalContext): number {
  const margin = ctx.bestRivalFinal - ctx.myTotal;
  const pressure = Math.max(0, ctx.view.discardPile.length - 12) * 0.4;
  if (ctx.level === "easy") {
    if (ctx.myTotal <= 12) return CALL_BONUS + margin;
    return margin - 8 + pressure;
  }
  if (ctx.level === "medium") {
    if (ctx.myTotal <= 10 && ctx.myTotal <= ctx.lowestRival) return CALL_BONUS + margin;
    return margin - 8 + pressure;
  }
  const p = winProbability(ctx);
  if (p >= 0.6) return CALL_BONUS + margin + p;
  return margin - 8 + pressure;
}

// ---- Command powers ----------------------------------------------------------

function scoreInformation(ctx: EvalContext, alreadyKnown: boolean, leadingTarget: boolean): number {
  if (alreadyKnown) return NEVER;
  const bonus = leadingTarget && ctx.level !== "easy" ? 0.8 : 0;
  return infoValue(ctx.level) + bonus;
}

function scoreExchange(ctx: EvalContext, ownSlot: number, targetPlayer: PlayerId, targetSlot: number): number {
  if (ctx.level === "easy") return -2;
  const mine = knownCardAt(ctx.view, ctx.me, ownSlot);
  const score = slotValue(ctx, ownSlot) - opponentSlotValue(ctx, targetPlayer, targetSlot);
  return gate(mine !== null && mine.value >= (ctx.level === "medium" ? 8 : 1), score);
}

function scoreWipeout(ctx: EvalContext, slotIndex: number): number {
  const card = knownCardAt(ctx.view, ctx.me, slotIndex);
  if (ctx.level === "easy") return gate(card !== null && card.value >= 8, slotValue(ctx, slotIndex));
  if (ctx.level === "medium") return gate(card !== null && card.value >= 4, slotValue(ctx, slotIndex));
  const value = card ? card.value : ctx.pool.expectedValue;
  return gate(value > 1, value);
}

/** Extra value on hard when TAKE_A_ROUND reveals a hidden slot of the leading rival. */
const TAKE_A_ROUND_LEADER_BONUS = 0.5;

function scoreTakeARound(ctx: EvalContext, p: Extract<CopyableParams, { command: "TAKE_A_ROUND" }>): number {
  if (ctx.level === "easy") return -2;
  const hiddenPicks = p.picks.filter((pick) => knownCardAt(ctx.view, pick.player, pick.slot) === null);
  if (hiddenPicks.length === 0) return NEVER;
  let score = infoValue(ctx.level) * hiddenPicks.length;
  if (ctx.level === "hard" && ctx.leader !== ctx.me) {
    if (hiddenPicks.some((pick) => pick.player === ctx.leader)) score += TAKE_A_ROUND_LEADER_BONUS;
  }
  return score;
}

function scoreMessUp(ctx: EvalContext, targetPlayer: PlayerId): number {
  if (ctx.level === "easy") return -2;
  const hand = ctx.view.hands[targetPlayer] ?? [];
  const iKnow = hand.filter((s) => !s.hidden).length;
  let score = 0.5 * Math.min(2, hand.length) - 0.7 * iKnow;
  if (ctx.level === "hard" && targetPlayer === ctx.leader) score += 0.5;
  return gate(score > 0.5, score);
}

function scoreGiveOnly(ctx: EvalContext, ownSlot: number, targetPlayer: PlayerId): number {
  if (ctx.level === "easy") return -2;
  const card = knownCardAt(ctx.view, ctx.me, ownSlot);
  const value = card ? card.value : ctx.myHiddenValue;
  const score = value + (targetPlayer === ctx.leader ? value : 0.3 * value);
  return gate(card !== null && card.value >= 5, score);
}

/**
 * The caller's guess at who holds Demas. A visible thief is a sure guess; otherwise the bot
 * spreads the guess over the players whose hands it cannot see (uniform on easy and medium).
 */
function scoreGuess(ctx: EvalContext, suspect: PlayerId): number {
  for (let p = 0; p < ctx.view.config.playerCount; p++) {
    if (p === ctx.me) continue;
    for (const slot of ctx.view.hands[p] ?? []) {
      if (!slot.hidden && slot.card.command === "THIEF") return p === suspect ? 100 : 0;
    }
  }
  if (ctx.level === "hard") return hiddenSlots(ctx.view, suspect).length;
  return 1; // no information: every suspect looks the same
}

/**
 * Passing lets the trade through, so it only helps when the bot's own round is worse than the
 * holder's is likely to be. Hard weighs that; easy and medium always guess.
 */
function scorePassThief(ctx: EvalContext): number {
  if (ctx.level !== "hard") return 0;
  const mine = ctx.myTotal;
  const rivals = ctx.rivalEstimates.map((e) => e.total);
  const best = rivals.length > 0 ? Math.min(...rivals) : mine;
  // A trade gives the bot the holder's score. It is worth it when that is clearly below its own.
  return mine - best >= 3 ? 1 : -1;
}

/**
 * The SWAP_AND_SEE decision only moves the actor's own cards around. Position carries no
 * points in GOG, so every reordering scores the same as skipping: the bot keeps its hand as it is.
 */
const SWAP_AND_SEE_REORDER = -0.5;

function scoreCopyable(ctx: EvalContext, p: CopyableParams): number {
  switch (p.command) {
    case "SEE_OWN": {
      const base = scoreInformation(ctx, knownCardAt(ctx.view, ctx.me, p.slot) !== null, false);
      if (base === NEVER || ctx.level !== "hard") return base;
      return base + Math.min(1, ctx.myEstimate.hiddenCount * 0.15);
    }
    case "PEEK_OTHER":
      return scoreInformation(ctx, knownCardAt(ctx.view, p.targetPlayer, p.slot) !== null, p.targetPlayer === ctx.leader);
    case "EXCHANGE":
      return scoreExchange(ctx, p.ownSlot, p.targetPlayer, p.targetSlot);
    case "WIPEOUT":
      return scoreWipeout(ctx, p.slot);
    case "TAKE_A_ROUND":
      return scoreTakeARound(ctx, p);
    case "MESS_UP":
      return scoreMessUp(ctx, p.targetPlayer);
    case "GIVE_ONLY":
      return scoreGiveOnly(ctx, p.ownSlot, p.targetPlayer);
    case "SWAP_AND_SEE": {
      // Look at every card of your own: worth one information unit per card still unknown to the actor.
      const hidden = hiddenSlots(ctx.view, ctx.me).length;
      return hidden === 0 ? 0 : infoValue(ctx.level) * hidden;
    }
  }
}

function scoreResolve(ctx: EvalContext, params: CommandParams): number {
  if (params.command === "ITS_UP_TO_YOU") {
    const { command: _itself, copyCommand, ...rest } = params;
    void _itself;
    return scoreCopyable(ctx, { command: copyCommand, ...rest } as CopyableParams);
  }
  return scoreCopyable(ctx, params);
}

/** Scores one legal action. Higher is better. */
export function evaluateAction(ctx: EvalContext, action: Action): number {
  switch (action.type) {
    case "DRAW":
      return scoreDraw(ctx);
    case "KEEP_DRAWN":
      return scoreKeepDrawn(ctx, action.slotIndex);
    case "DISCARD_DRAWN":
      return scoreDiscardDrawn(ctx);
    case "TAKE_DISCARD":
      return scoreTakeDiscard(ctx, action.slotIndex);
    case "MATCH":
      return scoreMatch(ctx, action.slotIndex);
    case "CALL_READY":
      return scoreCallReady(ctx);
    case "RESOLVE_COMMAND":
      return scoreResolve(ctx, action.params);
    case "SKIP_COMMAND":
      return 0;
    case "SWAP_AND_SEE_DECISION":
      return SWAP_AND_SEE_REORDER;
    case "GUESS_THIEF":
      return scoreGuess(ctx, action.suspect);
    case "PASS_THIEF":
      return scorePassThief(ctx);
    case "START_NEXT_ROUND":
      return 0;
    default:
      return 0;
  }
}

/** Evaluates one legal action for one view. Public entry point of the evaluator. */
export function evaluate(view: PlayerView, action: Action, level: BotLevel): number {
  return evaluateAction(buildContext(view, level), action);
}
