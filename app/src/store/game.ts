import { create } from 'zustand';
import { LocalGameController } from '../controller';
import type { DisposableController, GameSetup } from '../controller';

interface GameStore {
  controller: DisposableController | null;
  setup: GameSetup | null;
  /** Starts a fresh game (and cancels the previous one). The game lives here, not in a screen, so rotating the device keeps it. */
  startGame(setup: GameSetup): void;
  endGame(): void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  controller: null,
  setup: null,
  startGame(setup) {
    get().controller?.dispose();
    set({ controller: new LocalGameController({ botCount: setup.botCount, botLevel: setup.botLevel }), setup });
  },
  endGame() {
    get().controller?.dispose();
    set({ controller: null, setup: null });
  },
}));
