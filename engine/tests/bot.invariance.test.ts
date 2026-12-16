import { describe, expect, it } from "vitest";
import { chooseBotAction } from "../src/bot/choose";
import { getLegalActions, getPlayerView } from "../src/index";
import type { RngState } from "../src/index";
import type { BotLevel } from "../src/bot/types";
import { collectSnapshots, swapUnknownCards, type SwapVariant } from "./botRunner";

const RNG: RngState = [0x12345678, 0x9abcdef0, 0x0badf00d, 0xdeadbeef];

describe("bot.invariance: the bot cannot use cards it does not know", () => {
  for (const level of ["easy", "medium", "hard"] as BotLevel[]) {
    it(`${level} decides the same when two unknown cards are swapped`, () => {
      const snapshots = collectSnapshots(100, 31000);
      let checked = 0;
      for (const [index, snap] of snapshots.entries()) {
        const variant: SwapVariant = index % 2 === 0 ? "draw-pile" : "two-opponents";
        const swapped = swapUnknownCards(snap.state, snap.actor, variant);
        if (!swapped) continue;
        const view = getPlayerView(snap.state, snap.actor);
        const legal = getLegalActions(snap.state, snap.actor);
        const otherView = getPlayerView(swapped, snap.actor);
        const otherLegal = getLegalActions(swapped, snap.actor);
        expect(JSON.stringify(otherView)).toBe(JSON.stringify(view));
        expect(JSON.stringify(otherLegal)).toBe(JSON.stringify(legal));
        const a = chooseBotAction({ view, legalActions: legal, level, rngState: RNG });
        const b = chooseBotAction({ view: otherView, legalActions: otherLegal, level, rngState: RNG });
        expect(b).toEqual(a);
        checked += 1;
      }
      expect(checked).toBeGreaterThan(60);
    }, 600000);
  }
});
