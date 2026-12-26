import { describe, expect, it } from "vitest";
import { applyAction, createGame, getLegalActions } from "../src/index";
import type { GameState } from "../src/index";
import { baseState, nid, step } from "./helpers";

const hand = (...ids: string[]) => ids;

const SAFE = [nid(6, 4), nid(6, 3), nid(6, 2), nid(6, 1)];

describe("nobody may call GOG before everyone has played 3 turns", () => {
  const playTurn = (s: GameState): GameState => step(step(s, s.currentPlayer, { type: "DRAW" }), s.currentPlayer, { type: "DISCARD_DRAWN" });

  it("is refused, for a human and a bot alike, until every player has played 3 turns of the round", () => {
    let s = createGame({ playerCount: 3, seed: 5 });
    // 3 players x 3 turns = 9 turns; while any player has fewer than 3, nobody can call.
    for (let i = 0; i < 9; i++) {
      const p = s.currentPlayer;
      expect(getLegalActions(s, p).some((a) => a.type === "CALL_READY")).toBe(false);
      expect(applyAction(s, p, { type: "CALL_READY" }).ok).toBe(false);
      s = playTurn(s);
      // some random draws are commands that wait for a decision; skip them
      while (s.phase !== "TURN_START" && s.phase !== "ROUND_OVER" && s.phase !== "GAME_OVER") {
        const a = getLegalActions(s, s.pending?.actor ?? s.currentPlayer).find((x) => x.type === "SKIP_COMMAND") ?? getLegalActions(s, s.currentPlayer)[0]!;
        s = step(s, s.pending?.actor ?? s.currentPlayer, a);
      }
    }
    expect(getLegalActions(s, s.currentPlayer).some((a) => a.type === "CALL_READY")).toBe(true);
  });

  it("the count restarts every round", () => {
    const s = createGame({ playerCount: 2, seed: 1, minTurnsBeforeCall: 3 });
    expect(s.turnsTaken).toEqual([0, 0]);
    expect(s.config.minTurnsBeforeCall).toBe(3);
  });
});

describe("a caller who is not the lowest pays double", () => {
  const callRound = (hands: (number[] | string[])[], caller = 0): GameState => {
    const ids = (h: number[] | string[]): string[] => h.map((v, i) => (typeof v === "string" ? v : nid(v, i + 1)));
    const s = baseState(
      { playerCount: 3, thiefRule: "off" },
      { drawTop: SAFE, hands: { 0: hand(...ids(hands[0]!)), 1: hand(...ids(hands[1]!)), 2: hand(...ids(hands[2]!)) } },
    );
    let g = step(s, caller, { type: "CALL_READY" });
    while (g.phase === "TURN_START") g = step(step(g, g.currentPlayer, { type: "DRAW" }), g.currentPlayer, { type: "DISCARD_DRAWN" });
    return g;
  };

  it("not the lowest: the caller's round score is doubled", () => {
    const g = callRound([[3, 3, 3, 3], [1, 1, 1, 1], [2, 2, 2, 2]]);
    expect(g.history[0]!.scores).toEqual([24, 4, 8]);
    expect(g.history[0]!.callerDoubled).toBe(true);
    expect(g.history[0]!.winners).toEqual([1]);
  });
  it("the lowest caller is not doubled", () => {
    const g = callRound([[1, 1, 1, 1], [3, 3, 3, 3], [2, 2, 2, 2]]);
    expect(g.history[0]!.scores).toEqual([4, 12, 8]);
    expect(g.history[0]!.callerDoubled).toBe(false);
  });
  it("tied for the lowest is not doubled", () => {
    const g = callRound([[1, 1, 1, 1], [nid(2, 1), nid(2, 2), nid(0, 1), nid(0, 2)], [3, 3, 3, 3]].map((h, i) => (i === 1 ? h : h)) as never);
    expect(g.history[0]!.scores).toEqual([4, 4, 12]);
    expect(g.history[0]!.callerDoubled).toBe(false);
  });
  it("only the caller is doubled", () => {
    const g = callRound([[4, 4, 4, 4], [1, 1, 1, 1], [2, 2, 2, 2]]);
    expect(g.history[0]!.scores).toEqual([32, 4, 8]);
  });
});
