import { describe, expect, it } from "vitest";
import { createGame } from "../src/index";
import { seedToRngState } from "../src/rng";
import { countCards } from "./helpers";

describe("createGame", () => {
  it("deals 4 cards each; players know only slots 0 and 1", () => {
    for (const n of [2, 3, 4] as const) {
      const s = createGame({ playerCount: n, seed: 42 });
      expect(s.hands).toHaveLength(n);
      s.hands.forEach((hand, p) => {
        expect(hand).toHaveLength(4);
        expect(hand.map((x) => x.knownBy)).toEqual([[p], [p], [], []]);
      });
      expect(s.discardPile).toHaveLength(1);
      expect(s.drawPile).toHaveLength(68 - 4 * n - 1);
      expect(countCards(s)).toBe(68);
      expect(s.phase).toBe("TURN_START");
      expect(s.currentPlayer).toBe(0);
      expect(s.round).toBe(1);
    }
  });
  it("applies defaults", () => {
    const s = createGame({ playerCount: 2, seed: 1 });
    expect(s.config.totalRounds).toBe(5);
    expect(s.config.failedMatchPenalty).toBe(10);
  });
  it("is deterministic for the same seed and differs for another seed", () => {
    const a = createGame({ playerCount: 4, seed: 123 });
    const b = createGame({ playerCount: 4, seed: 123 });
    const c = createGame({ playerCount: 4, seed: 124 });
    expect(a).toEqual(b);
    expect(a.drawPile).not.toEqual(c.drawPile);
  });
  it("accepts a 4-tuple seed and uses it directly", () => {
    const tuple: [number, number, number, number] = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0xdeadbeef];
    expect(seedToRngState(tuple)).toEqual(tuple);
    const a = createGame({ playerCount: 3, seed: tuple });
    const b = createGame({ playerCount: 3, seed: [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0xdeadbeef] });
    expect(a).toEqual(b);
    const c = createGame({ playerCount: 3, seed: [1, 2, 3, 4] });
    expect(c.drawPile).not.toEqual(a.drawPile);
  });
  it("expands a plain number seed to four uint32 words and never stores the seed", () => {
    const s = createGame({ playerCount: 2, seed: 42 });
    expect(s.rngState).toHaveLength(4);
    expect(s.rngState.every((w) => Number.isInteger(w) && w >= 0 && w <= 0xffffffff)).toBe(true);
    expect(s.config).not.toHaveProperty("seed");
    expect(JSON.stringify(s)).not.toContain('"seed"');
  });
  it("rejects invalid configs", () => {
    expect(() => createGame({ playerCount: 8, seed: 1 })).toThrow(); // 2 to 7 players are allowed now
    expect(() => createGame({ playerCount: 2, seed: 1, totalRounds: 0 })).toThrow();
  });
  it("rejects an all-zero tuple seed and never expands a number seed to all zero", () => {
    expect(() => createGame({ playerCount: 2, seed: [0, 0, 0, 0] })).toThrow(RangeError);
    expect(() => seedToRngState([0, 0, 0, 0])).toThrow(/all zero/);
    for (let seed = 0; seed < 2000; seed++) {
      const state = seedToRngState(seed);
      expect(state.some((w) => w !== 0)).toBe(true);
    }
  });
  it("rejects invalid seeds with RangeError", () => {
    const bad: unknown[] = [
      NaN,
      Infinity,
      "42",
      null,
      undefined,
      [1, 2, 3],
      [1, 2, 3, 4, 5],
      [1, 2, 3, -1],
      [1, 2, 3, 1.5],
      [1, 2, 3, 0x100000000],
    ];
    for (const seed of bad) {
      expect(() => createGame({ playerCount: 2, seed: seed as number })).toThrow(RangeError);
    }
  });
});
