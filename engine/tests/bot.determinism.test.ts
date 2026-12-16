import { describe, expect, it } from "vitest";
import { chooseBotAction } from "../src/bot/choose";
import { getLegalActions, getPlayerView } from "../src/index";
import type { RngState } from "../src/index";
import type { BotLevel } from "../src/bot/types";
import { collectSnapshots } from "./botRunner";

const RNG: RngState = [1, 2, 3, 4];
const DELAY: Record<BotLevel, [number, number]> = { easy: [700, 1600], medium: [500, 1300], hard: [400, 1100] };

describe("bot.determinism", () => {
  for (const level of ["easy", "medium", "hard"] as BotLevel[]) {
    it(`${level} returns the same decision for the same input`, () => {
      const snapshots = collectSnapshots(50, 42000);
      for (const snap of snapshots) {
        const view = getPlayerView(snap.state, snap.actor);
        const legalActions = getLegalActions(snap.state, snap.actor);
        const input = { view, legalActions, level, rngState: RNG };
        const first = chooseBotAction(input);
        const second = chooseBotAction({ ...input, rngState: [...RNG] as RngState });
        expect(second).toEqual(first);
        expect(JSON.stringify(legalActions)).toContain(JSON.stringify(first.action));
        const [lo, hi] = DELAY[level];
        expect(first.suggestedDelayMs).toBeGreaterThanOrEqual(lo);
        expect(first.suggestedDelayMs).toBeLessThanOrEqual(hi);
      }
    }, 600000);
  }
});
