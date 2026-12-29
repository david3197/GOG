import {
  applyAction,
  chooseBotAction,
  createGame,
  eventsVisibleTo,
  getActingPlayer,
  getLegalActions,
  getBotView,
  getPlayerView,
} from 'gog-engine';
import type { Action, BotLevel, GameEvent, GameState, PlayerView, RngState } from 'gog-engine';
import type { DisposableController, SubmitResult } from './types';

export const HUMAN_SEAT = 0;

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const defaultScheduler: Scheduler = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface LocalGameOptions {
  botCount: 2 | 3 | 4 | 5 | 6;
  botLevel: BotLevel;
  /** A plain number is fine offline. Default: a fresh random seed. */
  seed?: number;
  totalRounds?: number;
  /** Injectable for tests. */
  scheduler?: Scheduler;
  /** Multiplies every bot delay (tests use 0). Default 1. */
  delayScale?: number;
}

/** Cheap 32-bit mixer (murmur3 fmix32) used to give every bot seat its own RNG state. */
function mix32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** A per-seat bot RNG state, never the game's. The words are never all zero. */
export function botRngState(seed: number, seat: number): RngState {
  const base = (seed ^ Math.imul(seat + 1, 0x9e3779b9)) >>> 0;
  const words: RngState = [mix32(base + 1), mix32(base + 2), mix32(base + 3), mix32(base + 4)];
  if (words.every((w) => w === 0)) words[0] = 1;
  return words;
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

/**
 * The offline controller: it owns the full GameState and the bot seats, and talks to the engine.
 * Seat 0 is the human; seats 1..botCount are bots. Bots act after their own suggested delay, one timer at a time.
 */
export class LocalGameController implements DisposableController {
  private state: GameState;
  private readonly botLevel: BotLevel;
  private readonly botSeats: number[];
  private readonly botRng: Map<number, RngState> = new Map();
  private readonly scheduler: Scheduler;
  private readonly delayScale: number;
  private readonly listeners = new Set<() => void>();
  private events: GameEvent[] = [];
  private timer: unknown = null;
  private disposed = false;
  private cachedView: PlayerView | null = null;
  private cachedLegal: Action[] | null = null;
  private cachedEvents: GameEvent[] | null = null;

  constructor(options: LocalGameOptions) {
    const seed = options.seed ?? randomSeed();
    this.botLevel = options.botLevel;
    this.scheduler = options.scheduler ?? defaultScheduler;
    // The reference game gives about five seconds per turn; the bots' own windows are shorter, so stretch them.
    this.delayScale = options.delayScale ?? 3;
    const playerCount = options.botCount + 1;
    // Every game in this app is against the bot, and David's rule cancels the thief there:
    // no guess phase, no score trade, Demas stays a normal 10-point card.
    this.state = createGame({ playerCount, seed, totalRounds: options.totalRounds, thiefRule: 'off' });
    this.botSeats = Array.from({ length: options.botCount }, (_, i) => i + 1);
    for (const seat of this.botSeats) this.botRng.set(seat, botRngState(seed, seat));
    // The deal is part of the game: the human sees what they may see of it (their first two cards).
    this.events = [];
    this.scheduleBot();
  }

  getView(): PlayerView {
    if (!this.cachedView) this.cachedView = getPlayerView(this.state, HUMAN_SEAT);
    return this.cachedView;
  }

  getLegalActions(): Action[] {
    if (!this.cachedLegal) this.cachedLegal = getLegalActions(this.state, HUMAN_SEAT);
    return this.cachedLegal;
  }

  recentEvents(): GameEvent[] {
    if (!this.cachedEvents) this.cachedEvents = eventsVisibleTo(this.events, HUMAN_SEAT);
    return this.cachedEvents;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  submit(action: Action): SubmitResult {
    if (this.disposed) return { ok: false, error: 'The game was closed' };
    const result = applyAction(this.state, HUMAN_SEAT, action);
    if (!result.ok) return { ok: false, error: result.error };
    this.commit(result.state, result.events);
    this.scheduleBot();
    return { ok: true };
  }

  private paused = false;

  setPaused(v: boolean): void {
    this.paused = v;
    if (v && this.timer !== null) {
      this.scheduler.clearTimeout(this.timer);
      this.timer = null;
    } else if (!v) this.scheduleBot();
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer !== null) {
      this.scheduler.clearTimeout(this.timer);
      this.timer = null;
    }
    this.listeners.clear();
  }

  private commit(next: GameState, events: GameEvent[]): void {
    this.state = next;
    this.events = this.events.concat(events);
    this.cachedView = null;
    this.cachedLegal = null;
    this.cachedEvents = null;
    for (const listener of [...this.listeners]) listener();
  }

  /** Schedules the next bot move when a bot is the one to act. Never blocks: the move runs from a timer. */
  private scheduleBot(): void {
    if (this.disposed || this.paused || this.timer !== null) return;
    const actor = getActingPlayer(this.state);
    if (actor === null || !this.botSeats.includes(actor)) return;
    const legalActions = getLegalActions(this.state, actor);
    if (legalActions.length === 0) return;
    const rngState = this.botRng.get(actor) as RngState;
    const decision = chooseBotAction({
      view: getBotView(this.state, actor),
      legalActions,
      level: this.botLevel,
      rngState,
    });
    this.botRng.set(actor, decision.rngState);
    const delay = Math.max(0, Math.round(decision.suggestedDelayMs * this.delayScale));
    this.timer = this.scheduler.setTimeout(() => {
      this.timer = null;
      if (this.disposed) return;
      const result = applyAction(this.state, actor, decision.action);
      if (!result.ok) {
        // A bot only ever picks one of the legal actions, so this cannot happen; stop instead of looping.
        return;
      }
      this.commit(result.state, result.events);
      this.scheduleBot();
    }, delay);
  }
}
