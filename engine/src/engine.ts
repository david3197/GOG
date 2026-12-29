import { canonicalDeckIds, getCard } from "./cards";
import {
  type Ctx,
  emit,
  isSlot,
  resolveCommand,
  resolveSwapDecision,
} from "./commands";
import { addReveal } from "./commands";
import { callAllowed, hasTurnAction } from "./legal";
import { seedToRngState, shuffleInState } from "./rng";
import { finalizeRound, thiefGuessRequired } from "./scoring";
import type { Action, ApplyResult, PowerCommand, GameConfig, GameState, PlayerId, ResolvedConfig, ThiefRule } from "./types";

const HAND_SIZE = 4;

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function allPlayerIds(s: GameState): PlayerId[] {
  return Array.from({ length: s.config.playerCount }, (_, i) => i);
}

// ---- Setup ----------------------------------------------------------------

export function createGame(config: GameConfig): GameState {
  if (!Number.isInteger(config.playerCount) || config.playerCount < 2 || config.playerCount > 7) throw new RangeError("playerCount must be 2 to 7");
  const totalRounds = config.totalRounds ?? 5;
  if (!Number.isInteger(totalRounds) || totalRounds < 1) throw new RangeError("totalRounds must be a positive integer");
  const failedMatchPenalty = config.failedMatchPenalty ?? 10;
  if (!Number.isFinite(failedMatchPenalty)) throw new RangeError("failedMatchPenalty must be a number");
  const thiefRule: ThiefRule = config.thiefRule ?? "swapWithGuess";
  if (thiefRule !== "swapWithGuess" && thiefRule !== "swap" && thiefRule !== "adopt" && thiefRule !== "off") {
    throw new RangeError('thiefRule must be "swapWithGuess", "swap", "adopt" or "off"');
  }
  const minTurnsBeforeCall = config.minTurnsBeforeCall ?? 3;
  if (!Number.isInteger(minTurnsBeforeCall) || minTurnsBeforeCall < 0) throw new RangeError("minTurnsBeforeCall must be 0 or more");
  const rngState = seedToRngState(config.seed);
  const resolved: ResolvedConfig = {
    playerCount: config.playerCount,
    totalRounds,
    failedMatchPenalty,
    thiefRule,
    minTurnsBeforeCall,
  };
  const s: GameState = {
    config: resolved,
    phase: "TURN_START",
    round: 1,
    startingPlayer: 0,
    currentPlayer: 0,
    hands: [],
    drawPile: [],
    discardPile: [],
    drawn: null,
    pending: null,
    caller: null,
    finalTurnQueue: [],
    penalties: [],
    history: [],
    rngState,
    winners: [],
  };
  dealRound(s);
  return s;
}

/** Shuffles a fresh deck and deals a new round. Mutates s. */
function dealRound(s: GameState): void {
  const n = s.config.playerCount;
  const deck = shuffleInState(s, canonicalDeckIds());
  s.hands = Array.from({ length: n }, () => []);
  s.reveals = [];
  s.turnsTaken = Array.from({ length: n }, () => 0);
  for (let p = 0; p < n; p++) {
    for (let i = 0; i < HAND_SIZE; i++) {
      const cardId = deck.pop() as string;
      s.hands[p]!.push({ cardId, knownBy: i < 2 ? [p] : [] });
    }
  }
  for (let p = 0; p < n; p++) for (const slot of [0, 1]) addReveal(s, p, p, slot, "INITIAL_PEEK");
  s.discardPile = [deck.pop() as string];
  s.drawPile = deck;
  s.drawn = null;
  s.pending = null;
  s.caller = null;
  s.finalTurnQueue = [];
  s.penalties = new Array<number>(n).fill(0);
  s.currentPlayer = s.startingPlayer;
  s.phase = "TURN_START";
}

// ---- Turn flow --------------------------------------------------------------

/** Skips players who cannot act during final turns (e.g. empty hand and nothing to draw). */
function beginTurn(ctx: Ctx): void {
  const s = ctx.s;
  s.phase = "TURN_START";
  while (!hasTurnAction(s, s.currentPlayer)) {
    emit(ctx, "TURN_SKIPPED", "all", { player: s.currentPlayer });
    s.finalTurnQueue.shift();
    const next = s.finalTurnQueue[0];
    if (next === undefined) {
      endRound(ctx);
      return;
    }
    s.currentPlayer = next;
  }
}

function endTurn(ctx: Ctx): void {
  const s = ctx.s;
  const taken = (s.turnsTaken ??= Array.from({ length: s.config.playerCount }, () => 0));
  taken[s.currentPlayer] = (taken[s.currentPlayer] ?? 0) + 1;
  s.drawn = null;
  s.pending = null;
  if (s.caller === null) {
    s.currentPlayer = (s.currentPlayer + 1) % s.config.playerCount;
    beginTurn(ctx);
    return;
  }
  s.finalTurnQueue.shift();
  const next = s.finalTurnQueue[0];
  if (next === undefined) {
    endRound(ctx);
    return;
  }
  s.currentPlayer = next;
  beginTurn(ctx);
}

function endRound(ctx: Ctx): void {
  const s = ctx.s;
  s.drawn = null;
  s.pending = null;
  if (thiefGuessRequired(s)) {
    // Nothing is revealed yet: the caller guesses before the hands are shown.
    s.phase = "THIEF_GUESS";
    s.currentPlayer = s.caller as PlayerId;
    emit(ctx, "THIEF_GUESS_REQUIRED", "all", { caller: s.caller });
    return;
  }
  ctx.events.push(...finalizeRound(s));
}

// ---- Draw pile ---------------------------------------------------------------

/** Reshuffles the discard pile (except its top card) into the draw pile when needed. */
function ensureDrawPile(ctx: Ctx): boolean {
  const s = ctx.s;
  if (s.drawPile.length > 0) return true;
  if (s.discardPile.length <= 1) return false;
  const top = s.discardPile.pop() as string;
  const rest = s.discardPile;
  s.discardPile = [top];
  s.drawPile = shuffleInState(s, rest);
  emit(ctx, "DRAW_PILE_RESHUFFLED", "all", { drawPileCount: s.drawPile.length });
  return true;
}

// ---- Action handlers -----------------------------------------------------------

function requireTurn(s: GameState, p: PlayerId, action: string, phase: GameState["phase"]): string | null {
  if (s.phase !== phase) return `${action} is not allowed in phase ${s.phase}`;
  if (p !== s.currentPlayer) return `It is player ${s.currentPlayer}'s turn, not player ${p}'s`;
  return null;
}

function doDraw(ctx: Ctx, p: PlayerId): string | null {
  const s = ctx.s;
  const err = requireTurn(s, p, "DRAW", "TURN_START");
  if (err) return err;
  if (!ensureDrawPile(ctx)) return "DRAW is illegal: the draw pile and discard pile are exhausted";
  const cardId = s.drawPile.pop() as string;
  s.drawn = { cardId, by: p };
  s.phase = "DRAWN_DECISION";
  emit(ctx, "CARD_DRAWN", [p], { player: p, cardId });
  emit(ctx, "DRAW_PERFORMED", "all", { player: p, drawPileCount: s.drawPile.length });
  return null;
}

function doKeepDrawn(ctx: Ctx, p: PlayerId, slotIndex: number): string | null {
  const s = ctx.s;
  const err = requireTurn(s, p, "KEEP_DRAWN", "DRAWN_DECISION");
  if (err) return err;
  if (!isSlot(s, p, slotIndex)) return `Invalid slot index ${String(slotIndex)}`;
  const drawn = s.drawn as NonNullable<GameState["drawn"]>;
  const replaced = s.hands[p]![slotIndex]!.cardId;
  s.hands[p]![slotIndex] = { cardId: drawn.cardId, knownBy: [p] };
  s.discardPile.push(replaced);
  emit(ctx, "CARD_KEPT", [p], { player: p, slotIndex, cardId: drawn.cardId });
  emit(ctx, "CARD_DISCARDED", "all", { player: p, cardId: replaced, reason: "REPLACED", slotIndex });
  endTurn(ctx);
  return null;
}

/**
 * The command a discarded card fires. Command cards fire their own. The 7 and the 8 let the player look
 * at one of their own cards, the 9 and the 10 at one card of another player (confirmed by playing: the
 * printed text of these four cards is only a "know more" prompt). Nothing fires when a card is taken.
 */
export function discardCommand(card: ReturnType<typeof getCard>): PowerCommand | null {
  if (card.kind === "command") return card.command && card.command !== "THIEF" ? card.command : null;
  if (card.kind === "number") {
    if (card.value === 7 || card.value === 8) return "SEE_OWN";
    if (card.value === 9 || card.value === 10) return "PEEK_OTHER";
  }
  return null;
}

function doDiscardDrawn(ctx: Ctx, p: PlayerId): string | null {
  const s = ctx.s;
  const err = requireTurn(s, p, "DISCARD_DRAWN", "DRAWN_DECISION");
  if (err) return err;
  const drawn = s.drawn as NonNullable<GameState["drawn"]>;
  const card = getCard(drawn.cardId);
  s.discardPile.push(drawn.cardId);
  s.drawn = null;
  emit(ctx, "CARD_DISCARDED", "all", { player: p, cardId: drawn.cardId, reason: "DISCARDED_DRAWN" });
  const command = discardCommand(card);
  if (command) {
    s.phase = "COMMAND_PENDING";
    s.pending = { command, actor: p, step: "RESOLVE" };
    emit(ctx, "COMMAND_PENDING", "all", { player: p, command });
    return null;
  }
  endTurn(ctx);
  return null;
}

function doTakeDiscard(ctx: Ctx, p: PlayerId, slotIndex: number): string | null {
  const s = ctx.s;
  const err = requireTurn(s, p, "TAKE_DISCARD", "TURN_START");
  if (err) return err;
  if (s.discardPile.length === 0) return "The discard pile is empty";
  if (!isSlot(s, p, slotIndex)) return `Invalid slot index ${String(slotIndex)}`;
  const taken = s.discardPile.pop() as string;
  const replaced = s.hands[p]![slotIndex]!.cardId;
  s.hands[p]![slotIndex] = { cardId: taken, knownBy: allPlayerIds(s) };
  s.discardPile.push(replaced);
  emit(ctx, "DISCARD_TAKEN", "all", { player: p, slotIndex, takenCardId: taken, discardedCardId: replaced });
  endTurn(ctx);
  return null;
}

function doMatch(ctx: Ctx, p: PlayerId, slotIndex: number): string | null {
  const s = ctx.s;
  const err = requireTurn(s, p, "MATCH", "TURN_START");
  if (err) return err;
  if (s.discardPile.length === 0) return "MATCH is illegal: the discard pile is empty";
  if (!isSlot(s, p, slotIndex)) return `Invalid slot index ${String(slotIndex)}`;
  const slot = s.hands[p]![slotIndex]!;
  const card = getCard(slot.cardId);
  const top = getCard(s.discardPile[s.discardPile.length - 1] as string);
  emit(ctx, "CARD_REVEALED", "all", { player: p, slotIndex, cardId: card.id });
  if (card.rankKey === top.rankKey) {
    s.hands[p]!.splice(slotIndex, 1);
    s.discardPile.push(card.id);
    emit(ctx, "MATCH_SUCCEEDED", "all", { player: p, slotIndex, cardId: card.id });
  } else {
    slot.knownBy = allPlayerIds(s);
    for (const v of allPlayerIds(s)) addReveal(s, v, p, slotIndex, "MATCH_FAILED");
    emit(ctx, "MATCH_FAILED", "all", { player: p, slotIndex, cardId: card.id, penalty: 0 });
    for (let k = 0; k < 2 && ensureDrawPile(ctx); k++) s.hands[p]!.push({ cardId: s.drawPile.pop() as string, knownBy: [] });
  }
  endTurn(ctx);
  return null;
}

function doCallReady(ctx: Ctx, p: PlayerId): string | null {
  const s = ctx.s;
  const err = requireTurn(s, p, "CALL_READY", "TURN_START");
  if (err) return err;
  if (s.caller !== null) return "Someone has already called ready this round";
  if (!callAllowed(s)) return "Nobody may call GOG before every player has played their first turns";
  s.caller = p;
  const n = s.config.playerCount;
  s.finalTurnQueue = Array.from({ length: n - 1 }, (_, i) => (p + 1 + i) % n);
  emit(ctx, "READY_CALLED", "all", { caller: p, finalTurns: s.finalTurnQueue.slice() });
  s.currentPlayer = s.finalTurnQueue[0] as PlayerId;
  beginTurn(ctx);
  return null;
}

function doResolve(ctx: Ctx, p: PlayerId, action: Extract<Action, { type: "RESOLVE_COMMAND" }>): string | null {
  const s = ctx.s;
  const err = requireTurn(s, p, "RESOLVE_COMMAND", "COMMAND_PENDING");
  if (err) return err;
  const res = resolveCommand(ctx, p, action.params);
  if (!res.ok) return res.error;
  if (!res.awaitDecision) endTurn(ctx);
  return null;
}

function doSkipCommand(ctx: Ctx, p: PlayerId): string | null {
  const err = requireTurn(ctx.s, p, "SKIP_COMMAND", "COMMAND_PENDING");
  if (err) return err;
  emit(ctx, "COMMAND_SKIPPED", "all", { player: p, command: ctx.s.pending?.command });
  endTurn(ctx);
  return null;
}

function doSwapDecision(
  ctx: Ctx,
  p: PlayerId,
  action: Extract<Action, { type: "SWAP_AND_SEE_DECISION" }>,
): string | null {
  const err = requireTurn(ctx.s, p, "SWAP_AND_SEE_DECISION", "COMMAND_PENDING");
  if (err) return err;
  const res = resolveSwapDecision(ctx, p, action);
  if (!res.ok) return res.error;
  endTurn(ctx);
  return null;
}

function doGuessThief(ctx: Ctx, p: PlayerId, suspect: PlayerId): string | null {
  const s = ctx.s;
  if (s.phase !== "THIEF_GUESS") return `GUESS_THIEF is not allowed in phase ${s.phase}`;
  if (p !== s.caller) return "Only the caller may guess the thief";
  if (!Number.isInteger(suspect) || suspect < 0 || suspect >= s.config.playerCount || suspect === p) {
    return "suspect must be another player";
  }
  emit(ctx, "THIEF_GUESS_MADE", "all", { caller: p, suspect });
  ctx.events.push(...finalizeRound(s, suspect));
  return null;
}

function doPassThief(ctx: Ctx, p: PlayerId): string | null {
  const s = ctx.s;
  if (s.phase !== "THIEF_GUESS") return `PASS_THIEF is not allowed in phase ${s.phase}`;
  if (p !== s.caller) return "Only the caller may answer the thief";
  emit(ctx, "THIEF_PASSED", "all", { caller: p });
  ctx.events.push(...finalizeRound(s, null));
  return null;
}

function doStartNextRound(ctx: Ctx): string | null {
  const s = ctx.s;
  if (s.phase !== "ROUND_OVER") return `START_NEXT_ROUND is not allowed in phase ${s.phase}`;
  s.round += 1;
  s.startingPlayer = (s.startingPlayer + 1) % s.config.playerCount;
  dealRound(s);
  emit(ctx, "ROUND_STARTED", "all", { round: s.round, startingPlayer: s.startingPlayer });
  for (let p = 0; p < s.config.playerCount; p++) {
    emit(ctx, "INITIAL_PEEK", [p], {
      player: p,
      cards: [0, 1].map((slot) => ({ slot, cardId: s.hands[p]![slot]!.cardId })),
    });
  }
  return null;
}

function dispatch(ctx: Ctx, p: PlayerId, action: Action): string | null {
  switch (action.type) {
    case "DRAW":
      return doDraw(ctx, p);
    case "KEEP_DRAWN":
      return doKeepDrawn(ctx, p, action.slotIndex);
    case "DISCARD_DRAWN":
      return doDiscardDrawn(ctx, p);
    case "TAKE_DISCARD":
      return doTakeDiscard(ctx, p, action.slotIndex);
    case "MATCH":
      return doMatch(ctx, p, action.slotIndex);
    case "CALL_READY":
      return doCallReady(ctx, p);
    case "RESOLVE_COMMAND":
      return doResolve(ctx, p, action);
    case "SKIP_COMMAND":
      return doSkipCommand(ctx, p);
    case "SWAP_AND_SEE_DECISION":
      return doSwapDecision(ctx, p, action);
    case "GUESS_THIEF":
      return doGuessThief(ctx, p, action.suspect);
    case "PASS_THIEF":
      return doPassThief(ctx, p);
    case "START_NEXT_ROUND":
      return doStartNextRound(ctx);
    default:
      return `Unknown action type: ${String((action as { type?: unknown }).type)}`;
  }
}

/** Applies an action to a copy of the state. Never mutates the input and never throws. */
export function applyAction(state: GameState, playerId: PlayerId, action: Action): ApplyResult {
  try {
    if (!Number.isInteger(playerId) || playerId < 0 || playerId >= state.config.playerCount) {
      return { ok: false, error: `Invalid player id ${String(playerId)}` };
    }
    if (!action || typeof action !== "object") return { ok: false, error: "Action must be an object" };
    if (state.phase === "GAME_OVER") return { ok: false, error: "The game is over" };
    const ctx: Ctx = { s: deepClone(state), events: [] };
    ctx.s.reveals = [];
    const error = dispatch(ctx, playerId, action);
    if (error !== null) return { ok: false, error };
    return { ok: true, state: ctx.s, events: ctx.events };
  } catch (e) {
    return { ok: false, error: `Invalid action: ${e instanceof Error ? e.message : String(e)}` };
  }
}
