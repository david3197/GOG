import { describe, expect, it } from "vitest";
import { createGame } from "../src/index";

describe("player count", () => {
  it.each([2, 3, 4, 5, 6, 7])("%i players: every hand has four cards and no card is dealt twice", (n) => {
    const s = createGame({ playerCount: n, seed: n });
    expect(s.hands).toHaveLength(n);
    const ids = [...s.hands.flat().map((x) => x.cardId), ...s.drawPile, ...s.discardPile];
    expect(s.hands.every((h) => h.length === 4)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(68);
  });
  it("rejects fewer than 2 and more than 7", () => {
    expect(() => createGame({ playerCount: 1, seed: 1 })).toThrow(RangeError);
    expect(() => createGame({ playerCount: 8, seed: 1 })).toThrow(RangeError);
  });
});
