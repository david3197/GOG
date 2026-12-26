import { applyAction, createGame, getLegalActions } from 'gog-engine';
import type { Action, CommandType, GameState } from 'gog-engine';

/** A game state parked in COMMAND_PENDING for the human (seat 0), built by editing the JSON-safe state. */
export function commandState(
  command: Exclude<CommandType, 'THIEF'>,
  opts: { playerCount?: 2 | 3 | 4; discard?: string[]; step?: 'RESOLVE' | 'SWAP_DECISION' } = {},
): GameState {
  const base = createGame({ playerCount: opts.playerCount ?? 3, seed: 7, minTurnsBeforeCall: 0 });
  const state: GameState = JSON.parse(JSON.stringify(base)) as GameState;
  state.phase = 'COMMAND_PENDING';
  state.currentPlayer = 0;
  state.drawn = null;
  state.pending = { command, actor: 0, step: opts.step ?? 'RESOLVE' };
  if (opts.discard) state.discardPile = opts.discard;
  return state;
}

export function legalOf(state: GameState): Action[] {
  return getLegalActions(state, 0);
}

export function applies(state: GameState, action: Action): boolean {
  return applyAction(state, 0, action).ok;
}
