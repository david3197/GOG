export type PlayerId = number;

export type CommandType =
  | "SEE_OWN"
  | "PEEK_OTHER"
  | "EXCHANGE"
  | "WIPEOUT"
  | "TAKE_A_ROUND"
  | "MESS_UP"
  | "GIVE_ONLY"
  | "ITS_UP_TO_YOU"
  | "SWAP_AND_SEE"
  | "THIEF";

/** Commands that have a power when drawn and discarded. */
export type PowerCommand = Exclude<CommandType, "THIEF">;
/** Commands that ITS_UP_TO_YOU may copy. */
export type CopyableCommand = Exclude<CommandType, "THIEF" | "ITS_UP_TO_YOU">;

/**
 * How the THIEF card (Demas) settles at the end of a round when a player other than the
 * caller holds it.
 *
 * "swapWithGuess" (default) is the printed rule as David confirmed it on Dec 11, 2026: the
 * caller gets one guess at who holds Demas before anything is revealed. Right guess: nothing
 * happens. Wrong guess: the holder and the caller trade their round scores.
 * "swap" trades the scores with no guess, "adopt" gives the caller's numbers to the holder
 * without a guess (the two readings of his earlier sentence, kept as switches).
 * "off" cancels the thief rule completely: Demas stays in the deck as a normal 10-point card.
 * David's Dec 11, 2026 addition: the rule is cancelled in every two-player game and in every
 * game against the bot, so a two-player table never asks the question whatever this says.
 */
export type ThiefRule = "swapWithGuess" | "swap" | "adopt" | "off";

export interface Card {
  id: string;
  kind: "number" | "command";
  value: number;
  command?: CommandType;
  contentKey: string;
  rankKey: string;
}

/** Why a card was shown for a moment. */
export type RevealSource = "INITIAL_PEEK" | "SEE_OWN" | "PEEK_OTHER" | "TAKE_A_ROUND" | "SWAP_AND_SEE" | "MATCH_FAILED";

/** A card one player was allowed to look at during the last action. Cleared by the next action. */
export interface RevealRecord {
  seq: number;
  viewer: PlayerId;
  player: PlayerId;
  slot: number;
  cardId: string;
  source: RevealSource;
}

export interface Slot {
  cardId: string;
  /** Players who currently know which card is in this slot. */
  knownBy: PlayerId[];
}

/** 128-bit PRNG state: four uint32 words. JSON-safe. */
export type RngState = [number, number, number, number];

export interface GameConfig {
  playerCount: number;
  /** Default 5. */
  totalRounds?: number;
  /**
   * Input only: never stored in the game state or sent to clients.
   * A plain number is expanded to four uint32 words with a splitmix-style mixer
   * (tests and offline games against the bot). On a server, pass a 4-tuple of uint32 words
   * from a cryptographically secure source (for example crypto.getRandomValues).
   */
  seed: number | RngState;
  /** Default 10. */
  failedMatchPenalty?: number;
  /** Default "adopt". See ThiefRule. */
  thiefRule?: ThiefRule;
  /** Nobody may call GOG until every player has played this many turns in the round. Default 3. */
  minTurnsBeforeCall?: number;
}

export interface ResolvedConfig {
  playerCount: number;
  totalRounds: number;
  failedMatchPenalty: number;
  thiefRule: ThiefRule;
  minTurnsBeforeCall: number;
}

export type Phase =
  | "TURN_START"
  | "DRAWN_DECISION"
  | "COMMAND_PENDING"
  | "THIEF_GUESS"
  | "ROUND_OVER"
  | "GAME_OVER";

// ---- Command parameters -------------------------------------------------

export interface SeeOwnArgs {
  slot: number;
  /** A second own card to look at as well. The engine offers pairs; a single slot is still accepted. */
  slot2?: number;
}
export interface PeekOtherArgs {
  targetPlayer: PlayerId;
  slot: number;
}
export interface ExchangeArgs {
  ownSlot: number;
  targetPlayer: PlayerId;
  targetSlot: number;
}
export interface WipeoutArgs {
  slot: number;
}
export interface TakeARoundArgs {
  /** One card from every player who still has cards, the actor included. */
  picks: { player: PlayerId; slot: number }[];
}
export interface MessUpArgs {
  targetPlayer: PlayerId;
}
export interface GiveOnlyArgs {
  ownSlot: number;
  targetPlayer: PlayerId;
}

/**
 * Parameters of every command that can be executed directly or copied.
 * SWAP_AND_SEE needs no target: it shows the actor their own cards.
 */
export type CopyableParams =
  | ({ command: "SEE_OWN" } & SeeOwnArgs)
  | ({ command: "PEEK_OTHER" } & PeekOtherArgs)
  | ({ command: "EXCHANGE" } & ExchangeArgs)
  | ({ command: "WIPEOUT" } & WipeoutArgs)
  | ({ command: "TAKE_A_ROUND" } & TakeARoundArgs)
  | ({ command: "MESS_UP" } & MessUpArgs)
  | ({ command: "GIVE_ONLY" } & GiveOnlyArgs)
  | { command: "SWAP_AND_SEE" };

/** ITS_UP_TO_YOU: `copyCommand` plus the (flat) params of the copied command. */
export type ItsUpToYouParams =
  | ({ command: "ITS_UP_TO_YOU"; copyCommand: "SEE_OWN" } & SeeOwnArgs)
  | ({ command: "ITS_UP_TO_YOU"; copyCommand: "PEEK_OTHER" } & PeekOtherArgs)
  | ({ command: "ITS_UP_TO_YOU"; copyCommand: "EXCHANGE" } & ExchangeArgs)
  | ({ command: "ITS_UP_TO_YOU"; copyCommand: "WIPEOUT" } & WipeoutArgs)
  | ({ command: "ITS_UP_TO_YOU"; copyCommand: "TAKE_A_ROUND" } & TakeARoundArgs)
  | ({ command: "ITS_UP_TO_YOU"; copyCommand: "MESS_UP" } & MessUpArgs)
  | ({ command: "ITS_UP_TO_YOU"; copyCommand: "GIVE_ONLY" } & GiveOnlyArgs)
  | { command: "ITS_UP_TO_YOU"; copyCommand: "SWAP_AND_SEE" };

export type CommandParams = CopyableParams | ItsUpToYouParams;

// ---- Actions --------------------------------------------------------------

export type Action =
  | { type: "DRAW" }
  | { type: "KEEP_DRAWN"; slotIndex: number }
  | { type: "DISCARD_DRAWN" }
  | { type: "TAKE_DISCARD"; slotIndex: number }
  | { type: "MATCH"; slotIndex: number }
  | { type: "CALL_READY" }
  | { type: "RESOLVE_COMMAND"; params: CommandParams }
  | { type: "SKIP_COMMAND" }
  /** SWAP_AND_SEE: swap the positions of two of your own cards (a and b are current slot indexes). */
  | { type: "SWAP_AND_SEE_DECISION"; a: number; b: number }
  /** The caller's one guess at who holds Demas. */
  | { type: "GUESS_THIEF"; suspect: PlayerId }
  /** The caller declines to guess: the trade happens. */
  | { type: "PASS_THIEF" }
  | { type: "START_NEXT_ROUND" };

export interface GameEvent {
  type: string;
  visibleTo: "all" | PlayerId[];
  data: Record<string, unknown>;
}

// ---- State ----------------------------------------------------------------

export interface PendingCommand {
  command: PowerCommand;
  actor: PlayerId;
  /** RESOLVE: waiting for RESOLVE_COMMAND. SWAP_DECISION: waiting for SWAP_AND_SEE_DECISION. */
  step: "RESOLVE" | "SWAP_DECISION";
}

export interface DrawnCard {
  cardId: string;
  by: PlayerId;
}

export interface RoundResult {
  round: number;
  /** Final round scores (after the thief rule). */
  scores: number[];
  /** Sum of card values in hand. */
  handValues: number[];
  /** Failed-match penalties. */
  penalties: number[];
  winners: PlayerId[];
  thiefHolder: PlayerId | null;
  /** The caller's guess, when the THIEF rule asked for one. */
  thiefSuspect: PlayerId | null;
  /** True when the caller chose not to guess (which lets the trade through). */
  thiefPassed: boolean;
  /** True when the THIEF rule changed a score this round. */
  thiefApplied: boolean;
  caller: PlayerId | null;
  /** The caller did not have the lowest score, so their score was doubled. */
  callerDoubled?: boolean;
}

export interface GameState {
  config: ResolvedConfig;
  phase: Phase;
  /** 1-based round number. */
  round: number;
  startingPlayer: PlayerId;
  currentPlayer: PlayerId;
  hands: Slot[][];
  /** Top of the draw pile is the LAST element. */
  drawPile: string[];
  /** Top of the discard pile is the LAST element. */
  discardPile: string[];
  drawn: DrawnCard | null;
  pending: PendingCommand | null;
  caller: PlayerId | null;
  /** Players still owed a final turn, in order (first = next to play). */
  finalTurnQueue: PlayerId[];
  /** Failed-match penalties accumulated in the current round. */
  penalties: number[];
  history: RoundResult[];
  rngState: RngState;
  winners: PlayerId[];
  /** Looks granted by the last action (transient: cleared at the start of every action). */
  reveals?: RevealRecord[];
  /** Turns each player has completed in this round (for the rule that stops an early GOG call). */
  turnsTaken?: number[];
  /** Counter that gives every reveal a unique, increasing seq. */
  revealSeq?: number;
}

export type ApplyResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: string };

// ---- Views ----------------------------------------------------------------

export type VisibleSlot = { hidden: true } | { hidden: false; card: Card };

/** The part of the config every client may see. Never contains the seed. */
export type PublicConfig = {
  playerCount: number;
  totalRounds: number;
  failedMatchPenalty: number;
  thiefRule: ThiefRule;
  minTurnsBeforeCall: number;
};

/** A temporary look: the card is face up for the moment the action that granted it is on screen. */
export interface ViewReveal {
  seq: number;
  player: PlayerId;
  slot: number;
  card: Card;
  source: RevealSource;
}

export interface PlayerView {
  viewer: PlayerId;
  /** Looks the viewer got from the last action. Hands are face down in `hands` during play. */
  reveals: ViewReveal[];
  config: PublicConfig;
  phase: Phase;
  round: number;
  startingPlayer: PlayerId;
  currentPlayer: PlayerId;
  hands: VisibleSlot[][];
  drawPileCount: number;
  discardPile: Card[];
  /** The viewer's own drawn card, or {hidden:true} if someone else holds one, or null. */
  drawn: Card | { hidden: true } | null;
  pending: {
    command: PowerCommand;
    actor: PlayerId;
    step: "RESOLVE" | "SWAP_DECISION";
  } | null;
  caller: PlayerId | null;
  finalTurnQueue: PlayerId[];
  penalties: number[];
  history: RoundResult[];
  totals: number[];
  winners: PlayerId[];
}
