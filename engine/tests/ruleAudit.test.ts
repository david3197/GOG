import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions, getPlayerView } from "../src/index";
import type { Action, CommandParams, GameState } from "../src/index";
import { baseState, cid, step } from "./helpers";

/**
 * One block per command card printed in content/cards.json (C1..C10). Each proves the same four things:
 * taking the card into the hand does nothing, discarding it fires exactly its effect once, the look (if the
 * card has one) is only a temporary reveal, and skipping leaves the board as it was.
 */
const resolve = (params: CommandParams): Action => ({ type: "RESOLVE_COMMAND", params });

const CARDS: { id: string; name: string; command: string; params: CommandParams; looks: boolean }[] = [
  { id: "C1", name: "St Peter (See your card)", command: "SEE_OWN", params: { command: "SEE_OWN", slot: 2 }, looks: true },
  { id: "C2", name: "St Thomas (Peek at other's card)", command: "PEEK_OTHER", params: { command: "PEEK_OTHER", targetPlayer: 1, slot: 3 }, looks: true },
  { id: "C3", name: "St Mark (Take a round)", command: "TAKE_A_ROUND", params: { command: "TAKE_A_ROUND", picks: [{ player: 0, slot: 3 }, { player: 1, slot: 2 }, { player: 2, slot: 1 }] }, looks: true },
  { id: "C4", name: "St Paul (Swap & See)", command: "SWAP_AND_SEE", params: { command: "SWAP_AND_SEE" }, looks: true },
  { id: "C5", name: "Zacchaeus (Exchange a card)", command: "EXCHANGE", params: { command: "EXCHANGE", ownSlot: 0, targetPlayer: 1, targetSlot: 2 }, looks: false },
  { id: "C6", name: "St Matthew (Give only)", command: "GIVE_ONLY", params: { command: "GIVE_ONLY", ownSlot: 0, targetPlayer: 1 }, looks: false },
  { id: "C7", name: "St Mary Magdalene (Wipeout one card)", command: "WIPEOUT", params: { command: "WIPEOUT", slot: 0 }, looks: false },
  { id: "C8", name: "Scribes and Pharisees (Mess up another's cards)", command: "MESS_UP", params: { command: "MESS_UP", targetPlayer: 1 }, looks: false },
  { id: "C9", name: "Adam and Eve (It's up to you)", command: "ITS_UP_TO_YOU", params: { command: "ITS_UP_TO_YOU", copyCommand: "SEE_OWN", slot: 2 }, looks: true },
];

const drawn = (command: string): GameState =>
  step(baseState({}, { drawTop: cid(command), ...(command === "ITS_UP_TO_YOU" ? { discardTop: cid("SEE_OWN") } : {}) }), 0, { type: "DRAW" });
/** Swap & See is two steps: the look, then the reorder decision (skipped here). */
const finish = (s: GameState, command: string): GameState => (s.pending ? step(s, 0, { type: "SKIP_COMMAND" }) : s);
const handsOf = (s: GameState): string[][] => s.hands.map((h) => h.map((x) => x.cardId));

for (const c of CARDS) {
  describe(`${c.id} ${c.name}`, () => {
    it("does nothing when it is taken into the hand", () => {
      const k = step(drawn(c.command), 0, { type: "KEEP_DRAWN", slotIndex: 3 });
      expect(k.pending).toBeNull();
      expect(k.phase).toBe("TURN_START");
      expect(k.currentPlayer).toBe(1);
      expect(getPlayerView(k, 0).reveals).toEqual([]);
    });
    it("fires exactly once, when it is discarded", () => {
      const d = step(drawn(c.command), 0, { type: "DISCARD_DRAWN" });
      expect(d.phase).toBe("COMMAND_PENDING");
      expect(d.pending?.command).toBe(c.command);
      expect(getLegalActions(d, 0).some((a) => a.type === "RESOLVE_COMMAND")).toBe(true);
      const looked = step(d, 0, resolve(c.params));
      const done = finish(looked, c.command);
      expect(done.pending).toBeNull();
      expect(done.phase).toBe("TURN_START");
      expect(applyAction(done, 0, resolve(c.params)).ok).toBe(false);
    });
    it(c.looks ? "shows what it looks at only as a temporary reveal" : "gives no look at all", () => {
      const looked = step(step(drawn(c.command), 0, { type: "DISCARD_DRAWN" }), 0, resolve(c.params));
      const v = getPlayerView(looked, 0);
      const done = finish(looked, c.command);
      expect(v.hands.flat().every((x) => x.hidden)).toBe(true);
      if (c.looks) {
        expect(v.reveals.length).toBeGreaterThan(0);
        const next = step(done, 1, { type: "DRAW" });
        expect(getPlayerView(next, 0).reveals).toEqual([]);
        expect(getPlayerView(next, 0).hands.flat().every((x) => x.hidden)).toBe(true);
      } else {
        expect(v.reveals).toEqual([]);
      }
    });
    it("skipping leaves the board unchanged", () => {
      const d = step(drawn(c.command), 0, { type: "DISCARD_DRAWN" });
      const k = step(d, 0, { type: "SKIP_COMMAND" });
      expect(handsOf(k)).toEqual(handsOf(d));
      expect(k.discardPile).toEqual(d.discardPile);
      expect(k.pending).toBeNull();
      expect(getPlayerView(k, 0).reveals).toEqual([]);
    });
  });
}

// The thief's end-of-round guess (THIEF_GUESS, GUESS_THIEF, PASS_THIEF) is covered in tests/scoring.test.ts.
describe("C10 Demas the penitent thief", () => {
  it("is not a discard-time command: discarding it opens no pending command", () => {
    const d = step(drawn("THIEF"), 0, { type: "DISCARD_DRAWN" });
    expect(d.pending).toBeNull();
    expect(d.phase).toBe("TURN_START");
  });
});

describe("number cards: 7 and 8 look at your own card, 9 and 10 at another player's, the rest do nothing", () => {
  const draw = (id: string): GameState => step(baseState({}, { drawTop: id }), 0, { type: "DRAW" });
  it.each([
    ["n7_3", "SEE_OWN"],
    ["n8_3", "SEE_OWN"],
    ["n9_3", "PEEK_OTHER"],
    ["n10_3", "PEEK_OTHER"],
  ])("%s fires %s only when it is discarded", (id, command) => {
    const kept = step(draw(id), 0, { type: "KEEP_DRAWN", slotIndex: 3 });
    expect(kept.pending).toBeNull();
    expect(getPlayerView(kept, 0).reveals).toEqual([]);
    const d = step(draw(id), 0, { type: "DISCARD_DRAWN" });
    expect(d.phase).toBe("COMMAND_PENDING");
    expect(d.pending?.command).toBe(command);
    const params: CommandParams = command === "SEE_OWN" ? { command: "SEE_OWN", slot: 1 } : { command: "PEEK_OTHER", targetPlayer: 2, slot: 0 };
    const done = step(d, 0, { type: "RESOLVE_COMMAND", params });
    expect(done.phase).toBe("TURN_START");
    const v = getPlayerView(done, 0);
    expect(v.hands.flat().every((x) => x.hidden)).toBe(true);
    expect(v.reveals.map((r) => [r.player, r.slot, r.source])).toEqual([[command === "SEE_OWN" ? 0 : 2, command === "SEE_OWN" ? 1 : 0, command]]);
    expect(getPlayerView(step(done, 1, { type: "DRAW" }), 0).reveals).toEqual([]);
  });
  it("skipping leaves the board unchanged", () => {
    const d = step(draw("n9_3"), 0, { type: "DISCARD_DRAWN" });
    const k = step(d, 0, { type: "SKIP_COMMAND" });
    expect(handsOf(k)).toEqual(handsOf(d));
    expect(k.pending).toBeNull();
  });
  it.each(["n1_3", "n2_3", "n3_3", "n4_3", "n5_3", "n6_3"])("%s fires nothing when discarded", (id) => {
    const d = step(draw(id), 0, { type: "DISCARD_DRAWN" });
    expect(d.pending).toBeNull();
    expect(d.phase).toBe("TURN_START");
  });
  it("the bots can use them: the legal actions of the 9 offer a look at each opponent card", () => {
    const d = step(draw("n9_3"), 0, { type: "DISCARD_DRAWN" });
    const looks = getLegalActions(d, 0).filter((a) => a.type === "RESOLVE_COMMAND");
    expect(looks.length).toBeGreaterThan(0);
  });
});

describe("C1 St Peter and the 7 and 8: two of your own cards", () => {
  it("the legal actions are pairs of own cards, and both cards come back as temporary reveals", () => {
    const d = step(drawn("SEE_OWN"), 0, { type: "DISCARD_DRAWN" });
    const looks = getLegalActions(d, 0).filter((a) => a.type === "RESOLVE_COMMAND");
    expect(looks).toHaveLength(6); // 4 cards: 6 pairs
    expect(looks.every((a) => a.type === "RESOLVE_COMMAND" && (a.params as { slot2?: number }).slot2 !== undefined)).toBe(true);
    const done = step(d, 0, resolve({ command: "SEE_OWN", slot: 1, slot2: 3 }));
    const v = getPlayerView(done, 0);
    expect(v.reveals.map((r) => [r.player, r.slot, r.source])).toEqual([[0, 1, "SEE_OWN"], [0, 3, "SEE_OWN"]]);
    expect(v.hands.flat().every((x) => x.hidden)).toBe(true);
    expect(getPlayerView(step(done, 1, { type: "DRAW" }), 0).reveals).toEqual([]);
  });
  it("the same card twice is refused", () => {
    const d = step(drawn("SEE_OWN"), 0, { type: "DISCARD_DRAWN" });
    expect(applyAction(d, 0, resolve({ command: "SEE_OWN", slot: 2, slot2: 2 })).ok).toBe(false);
  });
});
