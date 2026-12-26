import type { Action, GameEvent, PlayerView } from 'gog-engine';
import type { DisposableController, SubmitResult } from '../controller/types';
import { unrotateAction } from './rotate';
import type { GameSnapshot, RoomBackend } from './types';

/**
 * The controller of a player in an online room. It only reads the snapshot the host publishes for this player and
 * sends actions; the engine state is never here. The seat numbers it hands to the UI are already turned so the
 * local player is seat 0.
 */
export class RemoteGameController implements DisposableController {
  private snap: GameSnapshot;
  private listeners = new Set<() => void>();
  private sent = 0;
  private stop: (() => void) | null = null;
  private disposed = false;

  private constructor(
    private readonly backend: RoomBackend,
    private readonly roomId: string,
    private readonly seat: number,
    first: GameSnapshot,
  ) {
    this.snap = first;
  }

  /** Waits for the first snapshot, then keeps listening. */
  static connect(backend: RoomBackend, roomId: string, seat: number): Promise<RemoteGameController> {
    return new Promise((resolve) => {
      let ctrl: RemoteGameController | null = null;
      const stop = backend.watchState(roomId, (s) => {
        if (!s) return;
        if (!ctrl) {
          ctrl = new RemoteGameController(backend, roomId, seat, s);
          ctrl.stop = stop;
          resolve(ctrl);
        } else ctrl.receive(s);
      });
    });
  }

  private receive(s: GameSnapshot): void {
    if (this.disposed || s.rev <= this.snap.rev) return;
    this.snap = s;
    for (const l of [...this.listeners]) l();
  }

  getView(): PlayerView {
    return this.snap.view;
  }
  getLegalActions(): Action[] {
    return this.snap.legal;
  }
  recentEvents(): GameEvent[] {
    return this.snap.events;
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  submit(action: Action): SubmitResult {
    if (this.disposed) return { ok: false, error: 'The game was closed' };
    this.sent = Math.max(this.sent + 1, Date.now());
    void this.backend.pushAction(this.roomId, this.sent, unrotateAction(action, this.seat, this.snap.view.config.playerCount));
    return { ok: true };
  }
  dispose(): void {
    this.disposed = true;
    this.stop?.();
    this.listeners.clear();
  }
}
