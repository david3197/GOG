import type { Action, PlayerView, RngState } from "../types";

/** Bot difficulty. The three levels share one evaluator and differ in estimates, gates and noise. */
export type BotLevel = "easy" | "medium" | "hard";

/**
 * Everything a bot may use. There is deliberately no GameState here: the bot is a
 * pure function of what a human sitting at that seat could see.
 */
export interface BotInput {
  view: PlayerView;
  legalActions: Action[];
  level: BotLevel;
  /** The bot's own PRNG state. Never the game's. */
  rngState: RngState;
}

export interface BotDecision {
  /** Always the very element taken from `legalActions`. */
  action: Action;
  /** The bot's advanced PRNG state. */
  rngState: RngState;
  /** UI pacing only. */
  suggestedDelayMs: number;
}
