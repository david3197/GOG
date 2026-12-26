import { create } from 'zustand';
import { LocalGameController } from '../controller';
import type { DisposableController, GameSetup } from '../controller';

interface GameStore {
  controller: DisposableController | null;
  setup: GameSetup | null;
  /** Set while an online room game is running: leaving the game also closes the host and leaves the room. */
  online: { leave(): void } | null;
  startOnline(controller: DisposableController, setup: GameSetup, online: { leave(): void }): void;
  /** Starts a fresh game (and cancels the previous one). The game lives here, not in a screen, so rotating the device keeps it. */
  startGame(setup: GameSetup): void;
  endGame(): void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  controller: null,
  setup: null,
  online: null,
  startGame(setup) {
    get().controller?.dispose();
    get().online?.leave();
    set({ controller: new LocalGameController({ botCount: setup.botCount, botLevel: setup.botLevel }), setup, online: null });
  },
  startOnline(controller, setup, online) {
    get().controller?.dispose();
    get().online?.leave();
    set({ controller, setup, online });
  },
  endGame() {
    get().controller?.dispose();
    get().online?.leave();
    set({ controller: null, setup: null, online: null });
  },
}));
