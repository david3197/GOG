import { enumerateDecisionActions, enumerateResolveActions } from "./commands";
import type { Action, GameState, PlayerId } from "./types";

/** GOG can be called only after every player has played `minTurnsBeforeCall` turns of the round. */
export function callAllowed(s: GameState): boolean {
  const taken = s.turnsTaken ?? [];
  return Array.from({ length: s.config.playerCount }, (_, p) => taken[p] ?? 0).every((t) => t >= s.config.minTurnsBeforeCall);
}


export function canDraw(s: GameState): boolean {
  return s.drawPile.length > 0 || s.discardPile.length > 1;
}

/** Can this player do anything at TURN_START? (CALL_READY is always possible until someone has called.) */
export function hasTurnAction(s: GameState, player: PlayerId): boolean {
  if (s.caller === null) return true;
  if (canDraw(s)) return true;
  return s.discardPile.length > 0 && s.hands[player]!.length > 0;
}

/**
 * The only player allowed to act now: the current player, or the caller while he guesses
 * the thief. Null at ROUND_OVER (anyone may send START_NEXT_ROUND) and at GAME_OVER.
 */
export function getActingPlayer(s: GameState): PlayerId | null {
  if (s.phase === "ROUND_OVER" || s.phase === "GAME_OVER") return null;
  if (s.phase === "THIEF_GUESS") return s.caller;
  return s.currentPlayer;
}

/**
 * Lists legal actions. Note: TAKE_A_ROUND "one_each" combinations are capped
 * at 64 entries to keep the list small; any valid combination is still accepted by applyAction.
 */
export function getLegalActions(state: GameState, playerId: PlayerId): Action[] {
  const s = state;
  const out: Action[] = [];
  if (!Number.isInteger(playerId) || playerId < 0 || playerId >= s.config.playerCount) return out;
  const slots = Array.from({ length: s.hands[playerId]!.length }, (_, i) => i);
  switch (s.phase) {
    case "TURN_START":
      if (playerId !== s.currentPlayer) return out;
      if (canDraw(s)) out.push({ type: "DRAW" });
      if (s.discardPile.length > 0) {
        for (const slotIndex of slots) out.push({ type: "TAKE_DISCARD", slotIndex });
        for (const slotIndex of slots) out.push({ type: "MATCH", slotIndex });
      }
      if (s.caller === null && callAllowed(s)) out.push({ type: "CALL_READY" });
      return out;
    case "DRAWN_DECISION":
      if (playerId !== s.currentPlayer) return out;
      for (const slotIndex of slots) out.push({ type: "KEEP_DRAWN", slotIndex });
      out.push({ type: "DISCARD_DRAWN" });
      return out;
    case "COMMAND_PENDING":
      if (playerId !== s.currentPlayer || !s.pending) return out;
      out.push({ type: "SKIP_COMMAND" });
      out.push(...enumerateResolveActions(s, playerId));
      out.push(...enumerateDecisionActions(s, playerId));
      return out;
    case "THIEF_GUESS":
      if (playerId !== s.caller) return out;
      for (let suspect = 0; suspect < s.config.playerCount; suspect++) {
        if (suspect !== playerId) out.push({ type: "GUESS_THIEF", suspect });
      }
      out.push({ type: "PASS_THIEF" });
      return out;
    case "ROUND_OVER":
      out.push({ type: "START_NEXT_ROUND" });
      return out;
    case "GAME_OVER":
      return out;
  }
}
