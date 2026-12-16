import { describe, expect, it } from "vitest";
import { chooseBotAction } from "../src/bot/choose";
import { getLegalActions, getPlayerView } from "../src/index";
import type { Action, PlayerView, RngState } from "../src/index";
import { collectSnapshots } from "./botRunner";

const DECISIONS = 2000;
const RNG: RngState = [7, 11, 13, 17];

interface Fixture {
  view: PlayerView;
  legalActions: Action[];
}

describe("bot.speed", () => {
  it("averages under 3 ms and peaks under 100 ms per hard decision", () => {
    const snapshots = collectSnapshots(120, 77000);
    const fixtures: Fixture[] = snapshots.map((snap) => ({
      view: getPlayerView(snap.state, snap.actor),
      legalActions: getLegalActions(snap.state, snap.actor),
    }));
    let worst = 0;
    let total = 0;
    for (let i = 0; i < DECISIONS; i++) {
      const fixture = fixtures[i % fixtures.length] as Fixture;
      const start = performance.now();
      chooseBotAction({ view: fixture.view, legalActions: fixture.legalActions, level: "hard", rngState: RNG });
      const elapsed = performance.now() - start;
      total += elapsed;
      if (elapsed > worst) worst = elapsed;
    }
    const average = total / DECISIONS;
    console.log(`speed: ${DECISIONS} hard decisions, average ${average.toFixed(3)} ms, max ${worst.toFixed(3)} ms`);
    expect(average).toBeLessThan(3);
    expect(worst).toBeLessThan(100);
  }, 600000);
});
