import type { Action, BotLevel, GameEvent, PlayerView } from 'gog-engine';

export type SubmitResult = { ok: true } | { ok: false; error: string };

/**
 * Everything the UI knows about a game. It is written from the point of view of the LOCAL human (seat 0) and
 * never exposes the engine's GameState, so an OnlineGameController can implement the same interface.
 *
 * Contract for implementers:
 * - getView() and getLegalActions() return the SAME object until the game changes (React reads them through
 *   useSyncExternalStore, which needs a stable snapshot).
 * - subscribe() listeners are called after every change (the human's own actions and the bots' actions).
 * - recentEvents() is the log of events the human may see, oldest first. It only ever grows within a game.
 */
export interface GameController {
  getView(): PlayerView;
  getLegalActions(): Action[];
  submit(action: Action): SubmitResult;
  subscribe(listener: () => void): () => void;
  recentEvents(): GameEvent[];
}

export interface GameSetup {
  /** Number of bots, 2 to 6. The human is seat 0 and the bots are seats 1..n. */
  botCount: 2 | 3 | 4 | 5 | 6;
  botLevel: BotLevel;
}

/** Extra members of the offline controller that the app shell (not the game UI) uses. */
export interface DisposableController extends GameController {
  /** Cancels every pending timer. After dispose() the controller never changes again. */
  dispose(): void;
}
