import { describe, expect, it } from "vitest";
import { createGame, getLegalActions, getPlayerView, totalScores } from "../src/index";
import { autoStep, baseState, cid, countCards, expectFail, nid, play, step } from "./helpers";
import type { GameConfig, GameState } from "../src/index";

const SAFE_DRAWS = [nid(6, 4), nid(6, 3), nid(6, 2)]; // a 6 fires nothing when discarded (7 to 10 now do) // top is the last element

/** p0 calls ready; p1 and p2 draw and discard a harmless number card. */
function endRound(s: GameState): GameState {
  let g = step(s, 0, { type: "CALL_READY" });
  while (g.phase === "TURN_START") {
    g = step(g, g.currentPlayer, { type: "DRAW" });
    g = step(g, g.currentPlayer, { type: "DISCARD_DRAWN" });
  }
  return g;
}

const hand = (...ids: string[]) => ids;

describe("round scoring", () => {
  it("counts numbers at face value, commands 10, jesus -1, mary 0, judas 30", () => {
    const s = baseState({}, {
      drawTop: SAFE_DRAWS,
      hands: {
        0: hand(cid("SEE_OWN"), nid(-1), nid(30), nid(0)),
        1: hand(nid(1, 1), nid(1, 2), nid(1, 3), nid(1, 4)),
        2: hand(nid(2, 1), nid(2, 2), nid(2, 3), nid(2, 4)),
      },
    });
    const g = endRound(s);
    expect(g.phase).toBe("ROUND_OVER");
    const r = g.history[0]!;
    expect(r.handValues).toEqual([39, 4, 8]);
    expect(r.scores).toEqual([78, 4, 8]); // the caller is not the lowest: doubled
    expect(r.winners).toEqual([1]);
  });
  it("adds failed-match penalties", () => {
    const s = baseState({}, {
      drawTop: SAFE_DRAWS,
      hands: { 0: hand(nid(1), nid(1, 2), nid(1, 3), nid(1, 4)), 1: hand(nid(2), nid(2, 2), nid(2, 3), nid(2, 4)), 2: hand(nid(3), nid(3, 2), nid(3, 3), nid(3, 4)) },
    });
    s.penalties = [0, 0, 10];
    const g = endRound(s);
    expect(g.history[0]!.scores).toEqual([4, 8, 22]);
    expect(g.history[0]!.penalties).toEqual([0, 0, 10]);
  });
  it("all tied players win", () => {
    const s = baseState({}, {
      drawTop: SAFE_DRAWS,
      hands: { 0: hand(nid(3), nid(3, 2), nid(3, 3), nid(3, 4)), 1: hand(nid(1), nid(1, 2), nid(1, 3), nid(1, 4)), 2: hand(nid(2), nid(2, 2), nid(0), nid(0, 2)) },
    });
    const g = endRound(s);
    expect(g.history[0]!.scores).toEqual([24, 4, 4]);
    expect(g.history[0]!.winners).toEqual([1, 2]);
  });
  it("an empty hand scores 0", () => {
    const s = baseState({}, { drawTop: SAFE_DRAWS, hands: { 0: [] } });
    const g = endRound(s);
    expect(g.history[0]!.handValues[0]).toBe(0);
  });
});

describe("thief rule (Demas)", () => {
  /**
   * Base round scores in these hands: p0 (caller) 4, p1 (thief holder) 9, p2 8.
   * p1 holds THIEF + 0 + 0 + (-1) = 9, so the rule is visible in the numbers.
   */
  const thiefHands = {
    0: hand(nid(1), nid(1, 2), nid(1, 3), nid(1, 4)),
    1: hand(cid("THIEF"), nid(0), nid(0, 2), nid(-1)),
    2: hand(nid(2), nid(2, 2), nid(2, 3), nid(2, 4)),
  };
  const thiefState = (callerHolds = false, config: Partial<GameConfig> = {}) =>
    baseState(config, {
      drawTop: SAFE_DRAWS,
      hands: callerHolds
        ? { 0: hand(cid("THIEF"), nid(0), nid(0, 2), nid(-1)), 1: hand(nid(1), nid(1, 2), nid(1, 3), nid(1, 4)), 2: hand(nid(2), nid(2, 2), nid(2, 3), nid(2, 4)) }
        : thiefHands,
    });

  it("default rule: the caller may guess or pass, before anything is revealed", () => {
    const g = endRound(thiefState());
    expect(g.phase).toBe("THIEF_GUESS");
    expect(g.history).toHaveLength(0);
    expect(getLegalActions(g, 0)).toEqual([
      { type: "GUESS_THIEF", suspect: 1 },
      { type: "GUESS_THIEF", suspect: 2 },
      { type: "PASS_THIEF" },
    ]);
    expect(getLegalActions(g, 1)).toEqual([]);
    expect(getLegalActions(g, 2)).toEqual([]);
    // the hands are still hidden while the question is open
    expect(getPlayerView(g, 0).hands.flat().some((x) => x.hidden)).toBe(true);
    expectFail(g, 1, { type: "GUESS_THIEF", suspect: 1 }, "caller");
    expectFail(g, 1, { type: "PASS_THIEF" }, "caller");
    expectFail(g, 0, { type: "GUESS_THIEF", suspect: 0 }, "another player");
    expectFail(g, 0, { type: "GUESS_THIEF", suspect: 9 }, "another player");
    expectFail(g, 0, { type: "DRAW" }, "phase");
    expectFail(g, 0, { type: "START_NEXT_ROUND" }, "phase");
  });
  it("right guess: nothing happens, the scores stay as they are", () => {
    const g = step(endRound(thiefState()), 0, { type: "GUESS_THIEF", suspect: 1 });
    expect(g.phase).toBe("ROUND_OVER");
    expect(g.history[0]!.scores).toEqual([4, 9, 8]);
    expect(g.history[0]!.thiefHolder).toBe(1);
    expect(g.history[0]!.thiefSuspect).toBe(1);
    expect(g.history[0]!.thiefPassed).toBe(false);
    expect(g.history[0]!.thiefApplied).toBe(false);
    expect(g.history[0]!.winners).toEqual([0]);
  });
  it("wrong guess: the holder and the caller trade round scores", () => {
    const g = step(endRound(thiefState()), 0, { type: "GUESS_THIEF", suspect: 2 });
    expect(g.history[0]!.scores).toEqual([18, 4, 8]);
    expect(g.history[0]!.handValues).toEqual([4, 9, 8]);
    expect(g.history[0]!.thiefSuspect).toBe(2);
    expect(g.history[0]!.thiefPassed).toBe(false);
    expect(g.history[0]!.thiefApplied).toBe(true);
    expect(g.history[0]!.winners).toEqual([1]);
  });
  it("passing: no name is given and the trade happens anyway", () => {
    const g = step(endRound(thiefState()), 0, { type: "PASS_THIEF" });
    expect(g.phase).toBe("ROUND_OVER");
    expect(g.history[0]!.scores).toEqual([18, 4, 8]);
    expect(g.history[0]!.thiefSuspect).toBeNull();
    expect(g.history[0]!.thiefPassed).toBe(true);
    expect(g.history[0]!.thiefApplied).toBe(true);
    expect(g.history[0]!.winners).toEqual([1]);
  });
  it("a wrong guess that names a third player still trades with the real holder", () => {
    const g = step(endRound(thiefState()), 0, { type: "GUESS_THIEF", suspect: 2 });
    expect(g.history[0]!.thiefHolder).toBe(1);
    expect(g.history[0]!.scores[1]).toBe(4);
    expect(g.history[0]!.scores[2]).toBe(8);
  });
  it("nothing happens when the caller holds the thief: no question, no trade", () => {
    const g = endRound(thiefState(true));
    expect(g.phase).toBe("ROUND_OVER");
    expect(g.history[0]!.scores).toEqual([18, 4, 8]);
    expect(g.history[0]!.thiefHolder).toBe(0);
    expect(g.history[0]!.thiefSuspect).toBeNull();
    expect(g.history[0]!.thiefPassed).toBe(false);
    expect(g.history[0]!.thiefApplied).toBe(false);
  });
  it("nothing happens when the thief was discarded", () => {
    const g = endRound(baseState({}, { drawTop: SAFE_DRAWS, discardTop: cid("THIEF") }));
    expect(g.phase).toBe("ROUND_OVER");
    expect(g.history[0]!.thiefHolder).toBeNull();
    expect(g.history[0]!.thiefApplied).toBe(false);
  });
  it("nothing happens when the thief is still in the pack", () => {
    const g = endRound(baseState({}, { drawTop: SAFE_DRAWS }));
    expect(g.phase).toBe("ROUND_OVER");
    expect(g.history[0]!.thiefApplied).toBe(false);
  });
  it("the thief keeps its 10 points in hand, and the trade uses the scores before it", () => {
    const g = step(endRound(thiefState()), 0, { type: "GUESS_THIEF", suspect: 2 });
    expect(g.history[0]!.handValues[1]).toBe(9);
    expect(g.history[0]!.scores).toEqual([18, 4, 8]);
  });
  it("equal scores trade to the same numbers and count as nothing applied", () => {
    const s = baseState({}, {
      drawTop: SAFE_DRAWS,
      // caller 2+2+2+3 = 9, holder 10-1+0+0 = 9, third player 16
      hands: { 0: hand(nid(2), nid(2, 2), nid(2, 3), nid(3)), 1: hand(cid("THIEF"), nid(-1), nid(0), nid(0, 2)), 2: hand(nid(4), nid(4, 2), nid(4, 3), nid(4, 4)) },
    });
    const g = step(endRound(s), 0, { type: "PASS_THIEF" });
    expect(g.history[0]!.scores[0]).toBe(g.history[0]!.scores[1]);
    expect(g.history[0]!.thiefApplied).toBe(false);
  });
  it("thiefRule 'swap': the scores trade with no question", () => {
    const g = endRound(thiefState(false, { thiefRule: "swap" }));
    expect(g.phase).toBe("ROUND_OVER");
    expect(g.history[0]!.scores).toEqual([18, 4, 8]);
    expect(g.history[0]!.thiefSuspect).toBeNull();
    expect(g.history[0]!.thiefPassed).toBe(false);
    expect(g.history[0]!.winners).toEqual([1]);
  });
  it("thiefRule 'adopt': the holder takes the caller's numbers with no question", () => {
    const g = endRound(thiefState(false, { thiefRule: "adopt" }));
    expect(g.phase).toBe("ROUND_OVER");
    expect(g.history[0]!.scores).toEqual([4, 4, 8]);
    expect(g.history[0]!.thiefApplied).toBe(true);
    expect(g.history[0]!.winners).toEqual([0, 1]);
  });
  it("rejects an unknown thiefRule", () => {
    expect(() => createGame({ playerCount: 3, seed: 1, thiefRule: "steal" as never })).toThrow(RangeError);
  });

  describe("two players: the thief is cancelled", () => {
    /** 2 players: caller 0 with four 1s (4), p1 with four 2s (8) unless stated. */
    const two = (
      hands: Record<number, (string | [string, number[]])[]>,
      a: { discardTop?: string } = {},
      config: Partial<GameConfig> = {},
    ) => baseState({ playerCount: 2, ...config }, { drawTop: SAFE_DRAWS, hands, ...a });
    const callerHand = hand(nid(1), nid(1, 2), nid(1, 3), nid(1, 4));
    const otherHand = hand(nid(2), nid(2, 2), nid(2, 3), nid(2, 4));
    const thiefHand = hand(cid("THIEF"), nid(0), nid(0, 2), nid(-1));

    it("the thief with the other player: no question and no trade", () => {
      let g = step(two({ 0: callerHand, 1: thiefHand }), 0, { type: "CALL_READY" });
      g = step(g, 1, { type: "DRAW" });
      g = step(g, 1, { type: "DISCARD_DRAWN" });
      expect(g.phase).toBe("ROUND_OVER");
      expect(g.history[0]!.scores).toEqual([4, 9]);
      expect(g.history[0]!.thiefHolder).toBeNull();
      expect(g.history[0]!.thiefSuspect).toBeNull();
      expect(g.history[0]!.thiefApplied).toBe(false);
      expectFail(g, 0, { type: "GUESS_THIEF", suspect: 1 }, "phase");
      expectFail(g, 0, { type: "PASS_THIEF" }, "phase");
    });

    it("the thief in the caller's own hand: no question and no trade", () => {
      let g = step(two({ 0: thiefHand, 1: otherHand }), 0, { type: "CALL_READY" });
      g = step(g, 1, { type: "DRAW" });
      g = step(g, 1, { type: "DISCARD_DRAWN" });
      expect(g.phase).toBe("ROUND_OVER");
      expect(g.history[0]!.scores).toEqual([18, 8]);
      expect(g.history[0]!.thiefHolder).toBeNull();
      expect(g.history[0]!.thiefApplied).toBe(false);
    });

    it("the thief still in the pack: no question and no trade", () => {
      let g = step(two({ 0: callerHand, 1: otherHand }), 0, { type: "CALL_READY" });
      g = step(g, 1, { type: "TAKE_DISCARD", slotIndex: 0 });
      expect(g.phase).toBe("ROUND_OVER");
      expect(g.history[0]!.thiefHolder).toBeNull();
    });

    it("the thief discarded: no question and no trade", () => {
      let g = step(two({ 0: callerHand, 1: otherHand }, { discardTop: cid("THIEF") }), 0, { type: "CALL_READY" });
      g = step(g, 1, { type: "DRAW" });
      g = step(g, 1, { type: "DISCARD_DRAWN" });
      expect(g.phase).toBe("ROUND_OVER");
      expect(g.history[0]!.thiefHolder).toBeNull();
    });

    it("stays cancelled whatever the thiefRule switch says", () => {
      for (const rule of ["swapWithGuess", "swap", "adopt"] as const) {
        let g = step(two({ 0: callerHand, 1: thiefHand }, {}, { thiefRule: rule }), 0, { type: "CALL_READY" });
        g = step(g, 1, { type: "DRAW" });
        g = step(g, 1, { type: "DISCARD_DRAWN" });
        expect(g.phase).toBe("ROUND_OVER");
        expect(g.history[0]!.scores).toEqual([4, 9]);
        expect(g.history[0]!.thiefApplied).toBe(false);
      }
    });

    it("the Demas card still counts as 10 in hand", () => {
      let g = step(two({ 0: callerHand, 1: thiefHand }), 0, { type: "CALL_READY" });
      g = step(g, 1, { type: "DRAW" });
      g = step(g, 1, { type: "DISCARD_DRAWN" });
      expect(g.history[0]!.handValues[1]).toBe(9);
    });
  });

  describe("thiefRule 'off' (every game against the bot)", () => {
    it("three players, the thief in a hand: no question, no trade", () => {
      const g = endRound(thiefState(false, { thiefRule: "off" }));
      expect(g.phase).toBe("ROUND_OVER");
      expect(g.history[0]!.scores).toEqual([4, 9, 8]);
      expect(g.history[0]!.thiefHolder).toBeNull();
      expect(g.history[0]!.thiefSuspect).toBeNull();
      expect(g.history[0]!.thiefApplied).toBe(false);
      expectFail(g, 0, { type: "GUESS_THIEF", suspect: 1 }, "phase");
    });

    it("four players, the thief in a hand: no question, no trade", () => {
      const s = baseState({ playerCount: 4, thiefRule: "off" }, {
        drawTop: SAFE_DRAWS,
        hands: {
          0: hand(nid(1), nid(1, 2), nid(1, 3), nid(1, 4)),
          1: hand(cid("THIEF"), nid(0), nid(0, 2), nid(-1)),
          2: hand(nid(2), nid(2, 2), nid(2, 3), nid(2, 4)),
          3: hand(nid(4), nid(4, 2), nid(4, 3), nid(4, 4)),
        },
      });
      let g = step(s, 0, { type: "CALL_READY" });
      while (g.phase === "TURN_START") {
        g = step(g, g.currentPlayer, { type: "DRAW" });
        g = step(g, g.currentPlayer, { type: "DISCARD_DRAWN" });
      }
      expect(g.phase).toBe("ROUND_OVER");
      expect(g.history[0]!.thiefApplied).toBe(false);
      expect(g.history[0]!.scores).toEqual([4, 9, 8, 16]);
    });

    it("the deck still holds all 68 cards and Demas keeps its 10 points", () => {
      const g = endRound(thiefState(false, { thiefRule: "off" }));
      expect(g.history[0]!.handValues).toEqual([4, 9, 8]);
      expect(g.discardPile.length + g.drawPile.length + g.hands.flat().length).toBe(68);
    });

    it("accepts 'off' as a config value and still rejects nonsense", () => {
      expect(() => createGame({ playerCount: 3, seed: 1, thiefRule: "off" })).not.toThrow();
      expect(() => createGame({ playerCount: 3, seed: 1, thiefRule: "nope" as never })).toThrow(RangeError);
    });
  });
});

describe("multi-round game", () => {
  it("plays 2 rounds to GAME_OVER with correct totals, rotation and redeal", () => {
    let g = baseState({ totalRounds: 2, playerCount: 3, seed: 99 }, {});
    g = play(g, (x) => x.phase === "ROUND_OVER");
    expect(g.round).toBe(1);
    expect(g.history).toHaveLength(1);
    expect(getLegalActions(g, 2)).toEqual([{ type: "START_NEXT_ROUND" }]);
    expectFail(g, 0, { type: "DRAW" }, "phase");
    g = autoStep(g);
    expect(g.round).toBe(2);
    expect(g.startingPlayer).toBe(1);
    expect(g.currentPlayer).toBe(1);
    expect(g.phase).toBe("TURN_START");
    expect(g.caller).toBeNull();
    expect(g.penalties).toEqual([0, 0, 0]);
    g.hands.forEach((h, p) => {
      expect(h).toHaveLength(4);
      expect(h.map((x) => x.knownBy)).toEqual([[p], [p], [], []]);
    });
    expect(countCards(g)).toBe(68);
    g = play(g, (x) => x.phase === "GAME_OVER");
    expect(g.phase).toBe("GAME_OVER");
    expect(g.history).toHaveLength(2);
    const totals = totalScores(g);
    expect(totals).toEqual(g.history[0]!.scores.map((v, i) => v + g.history[1]!.scores[i]!));
    const min = Math.min(...totals);
    expect(g.winners).toEqual(totals.flatMap((t, i) => (t === min ? [i] : [])));
    expectFail(g, 0, { type: "START_NEXT_ROUND" }, "over");
    expect(getLegalActions(g, 0)).toEqual([]);
  });
  it("starting player rotates every round", () => {
    let g = baseState({ totalRounds: 4, playerCount: 4, seed: 5 }, {});
    const starters: number[] = [g.startingPlayer];
    for (let i = 0; i < 3; i++) {
      g = play(g, (x) => x.phase === "ROUND_OVER");
      g = autoStep(g);
      starters.push(g.startingPlayer);
    }
    expect(starters).toEqual([0, 1, 2, 3]);
  });
});
