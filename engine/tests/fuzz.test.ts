import { describe, expect, it } from "vitest";
import { applyAction, createGame, getActingPlayer, getLegalActions, getPlayerView } from "../src/index";
import type { Action } from "../src/index";
import { nextRandom, seedToRngState } from "../src/rng";
import { countCards } from "./helpers";

const MAX_STEPS = 20000;

describe("fuzz: 200 random full games", () => {
  it("never throws, conserves 68 cards, always terminates", () => {
    for (let game = 0; game < 200; game++) {
      const playerCount = (2 + (game % 3)) as 2 | 3 | 4;
      const totalRounds = 1 + (game % 3);
      let state = createGame({ playerCount, totalRounds, seed: 1000 + game * 7919 });
      let rng = seedToRngState(12345 + game);
      const pick = (n: number): number => {
        const r = nextRandom(rng);
        rng = r.state;
        return Math.floor(r.value * n);
      };
      let steps = 0;
      while (state.phase !== "GAME_OVER") {
        expect(++steps).toBeLessThan(MAX_STEPS);
        const actor = getActingPlayer(state) ?? 0;
        const legal = getLegalActions(state, actor);
        expect(legal.length).toBeGreaterThan(0);
        const action: Action = legal[pick(legal.length)]!;
        const result = applyAction(state, actor, action);
        if (!result.ok) throw new Error(`game ${game} step ${steps}: legal action rejected: ${JSON.stringify(action)} -> ${result.error}`);
        state = result.state;
        expect(countCards(state)).toBe(68);
        if (steps % 25 === 0) {
          for (let p = 0; p < playerCount; p++) JSON.stringify(getPlayerView(state, p));
          // a wrong-player action must be rejected, not thrown
          const wrong = ((getActingPlayer(state) ?? 0) + 1) % playerCount;
          if (state.phase !== "ROUND_OVER" && state.phase !== "GAME_OVER") {
            expect(applyAction(state, wrong, { type: "CALL_READY" }).ok).toBe(false);
          }
        }
      }
      expect(state.history).toHaveLength(totalRounds);
      expect(state.winners.length).toBeGreaterThan(0);
    }
  }, 120000);
});
