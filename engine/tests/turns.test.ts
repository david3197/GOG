import { describe, expect, it } from "vitest";
import { applyAction, getActingPlayer, getLegalActions } from "../src/index";
import { baseState, step, act, expectFail, arrange, cid, nid, countCards } from "./helpers";

describe("DRAW / KEEP_DRAWN / DISCARD_DRAWN", () => {
  it("DRAW shows the card only to the drawer and moves to DRAWN_DECISION", () => {
    const s = baseState();
    const r = act(s, 0, { type: "DRAW" });
    expect(r.state.phase).toBe("DRAWN_DECISION");
    expect(r.state.drawn).toEqual({ cardId: nid(0), by: 0 });
    const ev = r.events.find((e) => e.type === "CARD_DRAWN")!;
    expect(ev.visibleTo).toEqual([0]);
    expect(r.events.find((e) => e.type === "DRAW_PERFORMED")!.visibleTo).toBe("all");
  });
  it("rejects DRAW by the wrong player and in the wrong phase, without mutating", () => {
    const s = baseState();
    expectFail(s, 1, { type: "DRAW" }, "turn");
    const d = step(s, 0, { type: "DRAW" });
    expectFail(d, 0, { type: "DRAW" }, "phase");
    expectFail(d, 0, { type: "CALL_READY" }, "phase");
  });
  it("KEEP_DRAWN swaps into any slot, known only to drawer, old card goes public", () => {
    const d = step(baseState(), 0, { type: "DRAW" });
    const k = step(d, 0, { type: "KEEP_DRAWN", slotIndex: 2 });
    expect(k.hands[0]![2]).toEqual({ cardId: nid(0), knownBy: [0] });
    expect(k.discardPile[k.discardPile.length - 1]).toBe(nid(7));
    expect(k.drawn).toBeNull();
    expect(k.currentPlayer).toBe(1);
    expect(k.phase).toBe("TURN_START");
  });
  it("KEEP_DRAWN of a command card triggers no power", () => {
    const s = baseState({}, { drawTop: cid("EXCHANGE") });
    const k = step(step(s, 0, { type: "DRAW" }), 0, { type: "KEEP_DRAWN", slotIndex: 0 });
    expect(k.phase).toBe("TURN_START");
    expect(k.pending).toBeNull();
    expect(k.hands[0]![0]!.cardId).toBe(cid("EXCHANGE"));
  });
  it("KEEP_DRAWN rejects invalid slot indexes", () => {
    const d = step(baseState(), 0, { type: "DRAW" });
    for (const slotIndex of [-1, 4, 1.5, NaN]) expectFail(d, 0, { type: "KEEP_DRAWN", slotIndex }, "slot");
  });
  it("DISCARD_DRAWN of a number does nothing else", () => {
    const d = step(baseState(), 0, { type: "DRAW" });
    const k = step(d, 0, { type: "DISCARD_DRAWN" });
    expect(k.discardPile[k.discardPile.length - 1]).toBe(nid(0));
    expect(k.currentPlayer).toBe(1);
    expect(k.phase).toBe("TURN_START");
  });
  it("DISCARD_DRAWN of a command goes to COMMAND_PENDING", () => {
    const s = baseState({}, { drawTop: cid("SEE_OWN") });
    const k = step(step(s, 0, { type: "DRAW" }), 0, { type: "DISCARD_DRAWN" });
    expect(k.phase).toBe("COMMAND_PENDING");
    expect(k.pending).toEqual({ command: "SEE_OWN", actor: 0, step: "RESOLVE" });
    expect(k.discardPile[k.discardPile.length - 1]).toBe(cid("SEE_OWN"));
  });
  it("does not mutate the input state", () => {
    const s = baseState();
    const before = JSON.stringify(s);
    applyAction(s, 0, { type: "DRAW" });
    applyAction(s, 0, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("TAKE_DISCARD", () => {
  it("swaps the top discard into the slot as public knowledge", () => {
    const k = step(baseState(), 0, { type: "TAKE_DISCARD", slotIndex: 1 });
    expect(k.hands[0]![1]).toEqual({ cardId: nid(5, 2), knownBy: [0, 1, 2] });
    expect(k.discardPile[k.discardPile.length - 1]).toBe(nid(6));
    expect(k.currentPlayer).toBe(1);
  });
  it("triggers no power for a command on the discard pile", () => {
    const s = baseState({}, { discardTop: cid("MESS_UP") });
    const k = step(s, 0, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(k.phase).toBe("TURN_START");
    expect(k.pending).toBeNull();
  });
  it("rejects bad slot and wrong player", () => {
    const s = baseState();
    expectFail(s, 0, { type: "TAKE_DISCARD", slotIndex: 9 }, "slot");
    expectFail(s, 2, { type: "TAKE_DISCARD", slotIndex: 0 }, "turn");
  });
});

describe("MATCH", () => {
  it("success: slot removed, card goes to discard, no power, no penalty", () => {
    const k = step(baseState(), 0, { type: "MATCH", slotIndex: 0 });
    expect(k.hands[0]!.map((x) => x.cardId)).toEqual([nid(6), nid(7), nid(8)]);
    expect(k.discardPile[k.discardPile.length - 1]).toBe(nid(5));
    expect(k.penalties).toEqual([0, 0, 0]);
    expect(k.currentPlayer).toBe(1);
  });
  it("success on a command card matches by command type and triggers no power", () => {
    const s = baseState({}, { discardTop: cid("SEE_OWN", 2), hands: { 0: [cid("SEE_OWN", 1), nid(6), nid(7), nid(8)] } });
    const k = step(s, 0, { type: "MATCH", slotIndex: 0 });
    expect(k.hands[0]).toHaveLength(3);
    expect(k.phase).toBe("TURN_START");
    expect(k.pending).toBeNull();
  });
  it("failure: +10 penalty, card stays, everyone now knows it", () => {
    const r = act(baseState(), 0, { type: "MATCH", slotIndex: 1 });
    const k = r.state;
    expect(k.hands[0]).toHaveLength(4);
    expect(k.hands[0]![1]!.knownBy.sort()).toEqual([0, 1, 2]);
    expect(k.penalties).toEqual([10, 0, 0]);
    expect(k.discardPile[k.discardPile.length - 1]).toBe(nid(5, 2));
    expect(r.events.some((e) => e.type === "MATCH_FAILED" && e.visibleTo === "all")).toBe(true);
    expect(k.currentPlayer).toBe(1);
  });
  it("uses a custom failedMatchPenalty and accumulates", () => {
    let s = baseState({ failedMatchPenalty: 7 });
    s = step(s, 0, { type: "MATCH", slotIndex: 1 });
    s = step(s, 1, { type: "MATCH", slotIndex: 0 });
    s = step(s, 2, { type: "MATCH", slotIndex: 0 });
    s = step(s, 0, { type: "MATCH", slotIndex: 2 });
    expect(s.penalties).toEqual([14, 7, 7]);
  });
  it("rejects invalid slot and an empty discard pile", () => {
    const s = baseState();
    expectFail(s, 0, { type: "MATCH", slotIndex: 4 }, "slot");
    const empty = { ...s, discardPile: [] };
    expectFail(empty, 0, { type: "MATCH", slotIndex: 0 }, "empty");
  });
});

describe("CALL_READY", () => {
  it("gives every other player exactly one final turn, caller skips, then the round ends", () => {
    let s = baseState({}, { drawTop: [nid(1, 4), nid(2, 4)].reverse() });
    s = step(s, 0, { type: "CALL_READY" });
    expect(s.caller).toBe(0);
    expect(s.finalTurnQueue).toEqual([1, 2]);
    expect(s.currentPlayer).toBe(1);
    expectFail(s, 0, { type: "DRAW" }, "turn");
    expectFail(s, 1, { type: "CALL_READY" }, "already");
    s = step(s, 1, { type: "DRAW" });
    s = step(s, 1, { type: "DISCARD_DRAWN" });
    expect(s.currentPlayer).toBe(2);
    expect(s.phase).toBe("TURN_START");
    expectFail(s, 2, { type: "CALL_READY" }, "already");
    expect(getLegalActions(s, 2).some((a) => a.type === "CALL_READY")).toBe(false);
    s = step(s, 2, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(s.phase).toBe("ROUND_OVER");
    expect(s.history).toHaveLength(1);
    expect(s.history[0]!.caller).toBe(0);
  });
  it("works for 2 players", () => {
    let s = baseState({ playerCount: 2 });
    s = step(s, 0, { type: "CALL_READY" });
    expect(s.currentPlayer).toBe(1);
    s = step(s, 1, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(s.phase).toBe("ROUND_OVER");
  });
  it("a final-turn player who draws a command still resolves it before the round ends", () => {
    let s = baseState({ playerCount: 2 }, { drawTop: cid("SEE_OWN") });
    s = step(s, 0, { type: "CALL_READY" });
    s = step(s, 1, { type: "DRAW" });
    s = step(s, 1, { type: "DISCARD_DRAWN" });
    expect(s.phase).toBe("COMMAND_PENDING");
    s = step(s, 1, { type: "SKIP_COMMAND" });
    expect(s.phase).toBe("ROUND_OVER");
  });
  it("skips final-turn players who cannot act", () => {
    let s = baseState({ playerCount: 2 }, { hands: { 1: [] } });
    s.drawPile = [];
    s.discardPile = [nid(5, 2)];
    s = step(s, 0, { type: "CALL_READY" });
    expect(s.phase).toBe("ROUND_OVER");
  });
});

describe("draw pile exhaustion", () => {
  it("reshuffles all discards except the top into the draw pile, deterministically", () => {
    const s0 = baseState();
    const s = { ...s0, discardPile: [...s0.drawPile, ...s0.discardPile], drawPile: [] as string[] };
    const total = countCards(s);
    const a = act(s, 0, { type: "DRAW" });
    const b = act(s, 0, { type: "DRAW" });
    expect(a.state).toEqual(b.state);
    expect(a.events.some((e) => e.type === "DRAW_PILE_RESHUFFLED")).toBe(true);
    expect(a.state.discardPile).toEqual([nid(5, 2)]);
    expect(a.state.drawPile.length + 1).toBe(total - 1 - 3 * 4);
    expect(countCards(a.state)).toBe(total);
    expect(a.state.drawn!.by).toBe(0);
    expect(a.state.drawn!.cardId).not.toBe(nid(5, 2));
  });
  it("DRAW is illegal if nothing can be reshuffled", () => {
    const s = { ...baseState(), drawPile: [] as string[], discardPile: [nid(5, 2)] };
    expectFail(s, 0, { type: "DRAW" }, "exhausted");
    expect(getLegalActions(s, 0).some((a) => a.type === "DRAW")).toBe(false);
    expect(getLegalActions(s, 0).some((a) => a.type === "TAKE_DISCARD")).toBe(true);
  });
});

describe("getActingPlayer", () => {
  it("is the current player in turn phases, null at ROUND_OVER and GAME_OVER", () => {
    let s = baseState();
    expect(getActingPlayer(s)).toBe(0);
    s = step(s, 0, { type: "CALL_READY" });
    expect(getActingPlayer(s)).toBe(1);
    s = step(s, 1, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(getActingPlayer(s)).toBe(2);
    s = step(s, 2, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(s.phase).toBe("ROUND_OVER");
    expect(getActingPlayer(s)).toBeNull();
    let g = baseState({ totalRounds: 1 });
    g = step(g, 0, { type: "CALL_READY" });
    g = step(g, 1, { type: "TAKE_DISCARD", slotIndex: 0 });
    g = step(g, 2, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(g.phase).toBe("GAME_OVER");
    expect(getActingPlayer(g)).toBeNull();
  });
  it("is the caller during THIEF_GUESS", () => {
    let s = baseState({}, { hands: { 1: [[cid("THIEF"), [1]], [nid(2), [1]], nid(3), nid(4)] } });
    s = step(s, 0, { type: "CALL_READY" });
    s = step(s, 1, { type: "TAKE_DISCARD", slotIndex: 1 });
    s = step(s, 2, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(s.phase).toBe("THIEF_GUESS");
    expect(getActingPlayer(s)).toBe(s.caller);
    expect(getLegalActions(s, 0).map((a) => a.type)).toEqual(["GUESS_THIEF", "GUESS_THIEF", "PASS_THIEF"]);
    expect(getLegalActions(s, 1)).toEqual([]);
    expect(getLegalActions(s, 2)).toEqual([]);
  });

  it("ends the round on the last final turn when nobody holds the THIEF", () => {
    let s = baseState({});
    s = step(s, 0, { type: "CALL_READY" });
    s = step(s, 1, { type: "TAKE_DISCARD", slotIndex: 1 });
    s = step(s, 2, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(s.phase).toBe("ROUND_OVER");
    expect(getActingPlayer(s)).toBeNull();
    expect(s.history[0]!.thiefHolder).toBeNull();
    expect(s.history[0]!.thiefApplied).toBe(false);
  });
});

describe("misc validation", () => {
  it("never throws on garbage", () => {
    const s = baseState();
    const garbage = [null, undefined, 5, {}, { type: "NOPE" }, { type: "KEEP_DRAWN" }] as unknown[];
    for (const g of garbage) {
      const r = applyAction(s, 0, g as never);
      expect(r.ok).toBe(false);
    }
    expect(applyAction(s, 9, { type: "DRAW" }).ok).toBe(false);
    expect(applyAction(s, -1, { type: "DRAW" }).ok).toBe(false);
  });
  it("arrange helper conserves cards", () => {
    expect(countCards(arrange(baseState(), { discardTop: cid("THIEF") }))).toBe(68);
  });
});
