import { applyAction, createGame, eventsVisibleTo, getLegalActions, getPlayerView } from 'gog-engine';
import type { GameEvent, GameState } from 'gog-engine';
import { rotateAction, rotateEvent, rotateView } from './rotate';
import type { RoomBackend } from './types';

/**
 * Runs the game of a room. The host's device holds the only copy of the engine state, applies every action
 * (checking it comes from the seat that sent it) and publishes to each player a snapshot in their own point of
 * view, so nobody ever receives a card they may not see. Players never write the state, only their actions.
 */
export class GameHost {
  private state: GameState;
  private events: GameEvent[] = [];
  private rev = 0;
  private handled: Record<string, number> = {};
  private stop: (() => void) | null = null;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly backend: RoomBackend,
    private readonly roomId: string,
    /** Player uids by engine seat. */
    private readonly seats: string[],
    opts: { seed: number; totalRounds: number },
  ) {
    const n = seats.length;
    this.state = createGame({
      playerCount: n,
      seed: opts.seed,
      totalRounds: opts.totalRounds,
      // Without the thief when two people play (there is nobody to take from or to guess), as in the rooms rule.
      ...(n === 2 ? { thiefRule: 'off' as const } : {}),
    });
  }

  start(): void {
    this.publish();
    this.stop = this.backend.watchActions(this.roomId, (all) => {
      for (const [uid, entry] of Object.entries(all)) {
        if (entry.n <= (this.handled[uid] ?? 0)) continue;
        this.handled[uid] = entry.n;
        const seat = this.seats.indexOf(uid);
        if (seat < 0) continue;
        const result = applyAction(this.state, seat, entry.action);
        if (!result.ok) continue;
        this.state = result.state;
        this.events.push(...result.events);
        this.publish();
      }
    });
  }

  private publish(): void {
    this.rev += 1;
    const n = this.seats.length;
    const rev = this.rev;
    this.seats.forEach((uid, seat) => {
      const snap = {
        rev,
        view: rotateView(getPlayerView(this.state, seat), seat),
        legal: getLegalActions(this.state, seat).map((a) => rotateAction(a, seat, n)),
        events: eventsVisibleTo(this.events, seat).map((e) => rotateEvent(e, seat, n)),
      };
      // One write at a time, in order, so a slow write can never overwrite a newer snapshot.
      this.chain = this.chain.then(() => this.backend.publishState(this.roomId, uid, snap)).catch(() => undefined);
    });
  }

  dispose(): void {
    this.stop?.();
    this.stop = null;
  }
}
