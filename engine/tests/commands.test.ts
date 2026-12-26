import { describe, expect, it } from "vitest";
import { applyAction, getLegalActions, getPlayerView } from "../src/index";
import type { Action, CommandParams, CopyableCommand } from "../src/index";
import { cid, countCards, expectFail, nid, startCommand, step } from "./helpers";

const resolve = (params: CommandParams): Action => ({ type: "RESOLVE_COMMAND", params });

describe("SEE_OWN", () => {
  it("adds the actor to the slot's knownBy and ends the turn", () => {
    const s = startCommand("SEE_OWN");
    expect(s.hands[0]![2]!.knownBy).toEqual([]);
    const k = step(s, 0, resolve({ command: "SEE_OWN", slot: 2 }));
    expect(k.hands[0]![2]!.knownBy).toEqual([0]);
    expect(k.phase).toBe("TURN_START");
    expect(k.currentPlayer).toBe(1);
    expect(k.pending).toBeNull();
  });
  it("rejects bad slots, wrong params, wrong player; command stays pending", () => {
    const s = startCommand("SEE_OWN");
    expectFail(s, 0, resolve({ command: "SEE_OWN", slot: 4 }), "slot");
    expectFail(s, 0, resolve({ command: "PEEK_OTHER", targetPlayer: 1, slot: 0 }), "pending command");
    expectFail(s, 1, resolve({ command: "SEE_OWN", slot: 0 }), "turn");
    expectFail(s, 0, { type: "DRAW" }, "phase");
  });
  it("can be skipped", () => {
    const k = step(startCommand("SEE_OWN"), 0, { type: "SKIP_COMMAND" });
    expect(k.phase).toBe("TURN_START");
    expect(k.currentPlayer).toBe(1);
  });
});

describe("PEEK_OTHER", () => {
  it("lets the actor learn another player's card", () => {
    const k = step(startCommand("PEEK_OTHER"), 0, resolve({ command: "PEEK_OTHER", targetPlayer: 1, slot: 3 }));
    expect(k.hands[1]![3]!.knownBy).toEqual([0]);
    expect(k.hands[1]![0]!.knownBy).toEqual([1]);
  });
  it("rejects targeting self or an invalid player/slot", () => {
    const s = startCommand("PEEK_OTHER");
    expectFail(s, 0, resolve({ command: "PEEK_OTHER", targetPlayer: 0, slot: 0 }), "another player");
    expectFail(s, 0, resolve({ command: "PEEK_OTHER", targetPlayer: 7, slot: 0 }), "another player");
    expectFail(s, 0, resolve({ command: "PEEK_OTHER", targetPlayer: 1, slot: 8 }), "slot");
  });
});

describe("EXCHANGE", () => {
  it("swaps blindly and knowledge travels with the card", () => {
    const s = startCommand("EXCHANGE");
    const k = step(s, 0, resolve({ command: "EXCHANGE", ownSlot: 0, targetPlayer: 1, targetSlot: 2 }));
    expect(k.hands[1]![2]).toEqual({ cardId: nid(5), knownBy: [0] });
    expect(k.hands[0]![0]).toEqual({ cardId: nid(3), knownBy: [] });
    expect(countCards(k)).toBe(68);
  });
  it("rejects invalid targets", () => {
    const s = startCommand("EXCHANGE");
    expectFail(s, 0, resolve({ command: "EXCHANGE", ownSlot: 0, targetPlayer: 0, targetSlot: 2 }));
    expectFail(s, 0, resolve({ command: "EXCHANGE", ownSlot: 9, targetPlayer: 1, targetSlot: 2 }));
    expectFail(s, 0, resolve({ command: "EXCHANGE", ownSlot: 0, targetPlayer: 1, targetSlot: 9 }));
  });
});

describe("WIPEOUT", () => {
  it("throws the card on the discard pile without triggering its power", () => {
    const s = startCommand("WIPEOUT", { hands: { 0: [cid("EXCHANGE"), nid(6), nid(7), nid(8)] } });
    const k = step(s, 0, resolve({ command: "WIPEOUT", slot: 0 }));
    expect(k.hands[0]).toHaveLength(3);
    expect(k.discardPile[k.discardPile.length - 1]).toBe(cid("EXCHANGE"));
    expect(k.phase).toBe("TURN_START");
    expect(k.pending).toBeNull();
  });
  it("the thrown card can be matched by others afterwards", () => {
    const s = startCommand("WIPEOUT", { hands: { 0: [nid(6), nid(6, 2), nid(7), nid(8)], 1: [nid(6, 3), nid(2), nid(3), nid(4)] } });
    let k = step(s, 0, resolve({ command: "WIPEOUT", slot: 0 }));
    k = step(k, 1, { type: "MATCH", slotIndex: 0 });
    expect(k.hands[1]).toHaveLength(3);
    expect(k.penalties).toEqual([0, 0, 0]);
  });
});

describe("TAKE_A_ROUND", () => {
  it("learns one card from every player, the actor included", () => {
    const k = step(
      startCommand("TAKE_A_ROUND"),
      0,
      resolve({ command: "TAKE_A_ROUND", picks: [{ player: 0, slot: 3 }, { player: 1, slot: 2 }, { player: 2, slot: 1 }] }),
    );
    expect(k.hands[0]![3]!.knownBy).toContain(0);
    expect(k.hands[1]![2]!.knownBy).toEqual([0]);
    expect(k.hands[2]![1]!.knownBy).toEqual([2, 0]);
    expect(k.phase).toBe("TURN_START");
  });
  it("rejects missing, duplicate or invalid picks", () => {
    const s = startCommand("TAKE_A_ROUND");
    expectFail(s, 0, resolve({ command: "TAKE_A_ROUND", picks: [{ player: 0, slot: 0 }, { player: 1, slot: 0 }] }), "exactly one");
    expectFail(s, 0, resolve({ command: "TAKE_A_ROUND", picks: [{ player: 0, slot: 0 }, { player: 0, slot: 1 }, { player: 1, slot: 0 }] }), "one pick");
    expectFail(s, 0, resolve({ command: "TAKE_A_ROUND", picks: [{ player: 0, slot: 0 }, { player: 1, slot: 0 }, { player: 2, slot: 9 }] }), "invalid");
  });
  it("has no 'two of your own' mode any more: that shape is rejected", () => {
    const s = startCommand("TAKE_A_ROUND");
    expectFail(s, 0, { type: "RESOLVE_COMMAND", params: { command: "TAKE_A_ROUND", mode: "two_own", slots: [2, 3] } as never }, "picks");
  });
});

describe("MESS_UP", () => {
  it("shuffles the target's hand and clears all of its knowledge", () => {
    const s = startCommand("MESS_UP", { hands: { 1: [[nid(1), [0, 1]], [nid(2), [1]], [nid(3), [1, 2]], [nid(4), [1]]] } });
    const k = step(s, 0, resolve({ command: "MESS_UP", targetPlayer: 1 }));
    expect(k.hands[1]!.map((x) => x.cardId).sort()).toEqual([nid(1), nid(2), nid(3), nid(4)].sort());
    expect(k.hands[1]!.every((x) => x.knownBy.length === 0)).toBe(true);
    expect(k.hands[0]).toEqual(s.hands[0]);
    // deterministic
    expect(step(s, 0, resolve({ command: "MESS_UP", targetPlayer: 1 }))).toEqual(k);
  });
  it("rejects self-targeting", () => {
    expectFail(startCommand("MESS_UP"), 0, resolve({ command: "MESS_UP", targetPlayer: 0 }), "another player");
  });
});

describe("GIVE_ONLY", () => {
  it("moves the card to the end of the target's hand with its knowledge", () => {
    const k = step(startCommand("GIVE_ONLY"), 0, resolve({ command: "GIVE_ONLY", ownSlot: 0, targetPlayer: 1 }));
    expect(k.hands[0]).toHaveLength(3);
    expect(k.hands[1]).toHaveLength(5);
    expect(k.hands[1]![4]).toEqual({ cardId: nid(5), knownBy: [0] });
  });
  it("rejects self-targeting and bad slots", () => {
    const s = startCommand("GIVE_ONLY");
    expectFail(s, 0, resolve({ command: "GIVE_ONLY", ownSlot: 0, targetPlayer: 0 }));
    expectFail(s, 0, resolve({ command: "GIVE_ONLY", ownSlot: 5, targetPlayer: 1 }));
  });
});

describe("SWAP_AND_SEE", () => {
  /** Player 0 has just resolved SWAP_AND_SEE: every own card is known, the reorder decision is open. */
  const seeing = () => step(startCommand("SWAP_AND_SEE"), 0, resolve({ command: "SWAP_AND_SEE" }));

  it("shows the actor all four own cards and waits for the reorder decision", () => {
    const s = seeing();
    expect(s.phase).toBe("COMMAND_PENDING");
    expect(s.pending!.step).toBe("SWAP_DECISION");
    expect(s.hands[0]!.map((x) => x.knownBy.includes(0))).toEqual([true, true, true, true]);
    // Nobody else learns anything.
    expect(s.hands[0]!.every((x) => !x.knownBy.includes(1))).toBe(true);
    expectFail(s, 0, resolve({ command: "SWAP_AND_SEE" }), "no command");
    expectFail(s, 1, { type: "SWAP_AND_SEE_DECISION", a: 0, b: 1 }, "turn");
  });
  it("the reveal is private: the card ids go only to the actor", () => {
    const r = applyAction(startCommand("SWAP_AND_SEE"), 0, resolve({ command: "SWAP_AND_SEE" }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const reveal = r.events.find((e) => e.type === "COMMAND_SWAP_AND_SEE")!;
    expect(reveal.visibleTo).toEqual([0]);
    expect((reveal.data.cards as unknown[]).length).toBe(4);
    const open = r.events.find((e) => e.type === "SWAP_AND_SEE_WAITING")!;
    expect(open.visibleTo).toBe("all");
    expect(JSON.stringify(open.data)).not.toContain("cardId");
  });
  it("swaps the positions of two own cards and knowledge travels with each card", () => {
    const s = seeing();
    const before = s.hands[0]!.map((x) => ({ ...x }));
    const k = step(s, 0, { type: "SWAP_AND_SEE_DECISION", a: 0, b: 2 });
    expect(k.hands[0]![0]).toEqual(before[2]);
    expect(k.hands[0]![2]).toEqual(before[0]);
    expect(k.hands[0]![1]).toEqual(before[1]);
    expect(k.hands[0]![3]).toEqual(before[3]);
    expect(k.phase).toBe("TURN_START");
    expect(k.currentPlayer).toBe(1);
    expect(k.pending).toBeNull();
    expect(countCards(k)).toBe(68);
  });
  it("rejects a bad pair of slots", () => {
    const s = seeing();
    expectFail(s, 0, { type: "SWAP_AND_SEE_DECISION", a: 1, b: 1 }, "different");
    expectFail(s, 0, { type: "SWAP_AND_SEE_DECISION", a: 0, b: 4 }, "slot");
  });
  it("can be skipped at the decision step, which keeps the order", () => {
    const s = seeing();
    const k = step(s, 0, { type: "SKIP_COMMAND" });
    expect(k.phase).toBe("TURN_START");
    expect(k.hands[0]!.map((x) => x.cardId)).toEqual(s.hands[0]!.map((x) => x.cardId));
  });
  it("offers every pair of own slots plus skip at the decision step", () => {
    const legal = getLegalActions(seeing(), 0);
    const types = new Set(legal.map((a) => a.type));
    expect([...types].sort()).toEqual(["SKIP_COMMAND", "SWAP_AND_SEE_DECISION"]);
    const pairs = legal.filter((a) => a.type === "SWAP_AND_SEE_DECISION");
    expect(pairs).toHaveLength(6); // C(4,2)
  });
});

describe("THIEF", () => {
  it("has no power when discarded", () => {
    const s = startCommand("THIEF");
    expect(s.phase).toBe("TURN_START");
    expect(s.pending).toBeNull();
    expect(s.currentPlayer).toBe(1);
  });
});

describe("empty-hand targets", () => {
  it("makes the effect illegal but the command can be skipped", () => {
    const s = startCommand("PEEK_OTHER", { hands: { 1: [] } });
    expectFail(s, 0, resolve({ command: "PEEK_OTHER", targetPlayer: 1, slot: 0 }), "slot");
    const s2 = startCommand("MESS_UP", { hands: { 1: [] } });
    expectFail(s2, 0, resolve({ command: "MESS_UP", targetPlayer: 1 }), "no cards");
    const k = step(s2, 0, { type: "SKIP_COMMAND" });
    expect(k.currentPlayer).toBe(1);
  });
  it("one_each skips players with empty hands", () => {
    const s = startCommand("TAKE_A_ROUND", { hands: { 1: [] } });
    const k = step(s, 0, resolve({ command: "TAKE_A_ROUND", picks: [{ player: 0, slot: 0 }, { player: 2, slot: 0 }] }));
    expect(k.phase).toBe("TURN_START");
  });
  it("SWAP_AND_SEE on an empty hand is illegal and can be skipped", () => {
    const s = startCommand("SWAP_AND_SEE", { hands: { 0: [] } });
    expectFail(s, 0, resolve({ command: "SWAP_AND_SEE" }), "empty");
    expect(getLegalActions(s, 0)).toEqual([{ type: "SKIP_COMMAND" }]);
    expect(step(s, 0, { type: "SKIP_COMMAND" }).currentPlayer).toBe(1);
  });
});

describe("ITS_UP_TO_YOU", () => {
  const copies: Record<CopyableCommand, Action> = {
    SEE_OWN: resolve({ command: "ITS_UP_TO_YOU", copyCommand: "SEE_OWN", slot: 2 }),
    PEEK_OTHER: resolve({ command: "ITS_UP_TO_YOU", copyCommand: "PEEK_OTHER", targetPlayer: 1, slot: 3 }),
    EXCHANGE: resolve({ command: "ITS_UP_TO_YOU", copyCommand: "EXCHANGE", ownSlot: 0, targetPlayer: 1, targetSlot: 2 }),
    WIPEOUT: resolve({ command: "ITS_UP_TO_YOU", copyCommand: "WIPEOUT", slot: 0 }),
    TAKE_A_ROUND: resolve({
      command: "ITS_UP_TO_YOU",
      copyCommand: "TAKE_A_ROUND",
      picks: [{ player: 0, slot: 3 }, { player: 1, slot: 3 }, { player: 2, slot: 3 }],
    }),
    MESS_UP: resolve({ command: "ITS_UP_TO_YOU", copyCommand: "MESS_UP", targetPlayer: 1 }),
    GIVE_ONLY: resolve({ command: "ITS_UP_TO_YOU", copyCommand: "GIVE_ONLY", ownSlot: 0, targetPlayer: 2 }),
    SWAP_AND_SEE: resolve({ command: "ITS_UP_TO_YOU", copyCommand: "SWAP_AND_SEE" }),
  };
  const setup = (copy: string) => startCommand("ITS_UP_TO_YOU", { discardTop: cid(copy) });

  for (const copy of Object.keys(copies) as CopyableCommand[]) {
    it(`copies ${copy}`, () => {
      const s = setup(copy);
      expect(s.phase).toBe("COMMAND_PENDING");
      const k = step(s, 0, copies[copy]);
      expect(countCards(k)).toBe(68);
      switch (copy) {
        case "SEE_OWN":
          expect(k.hands[0]![2]!.knownBy).toEqual([0]);
          break;
        case "PEEK_OTHER":
          expect(k.hands[1]![3]!.knownBy).toEqual([0]);
          break;
        case "EXCHANGE":
          expect(k.hands[1]![2]!.cardId).toBe(nid(5));
          break;
        case "WIPEOUT":
          expect(k.hands[0]).toHaveLength(3);
          expect(k.discardPile[k.discardPile.length - 1]).toBe(nid(5));
          break;
        case "TAKE_A_ROUND":
          expect(k.hands[0]![3]!.knownBy).toEqual([0]);
          break;
        case "MESS_UP":
          expect(k.hands[1]!.every((x) => x.knownBy.length === 0)).toBe(true);
          break;
        case "GIVE_ONLY":
          expect(k.hands[2]).toHaveLength(5);
          break;
        case "SWAP_AND_SEE": {
          expect(k.phase).toBe("COMMAND_PENDING");
          expect(k.pending!.step).toBe("SWAP_DECISION");
          expect(k.hands[0]!.every((x) => x.knownBy.includes(0))).toBe(true);
          const done = step(k, 0, { type: "SWAP_AND_SEE_DECISION", a: 0, b: 1 });
          expect(done.phase).toBe("TURN_START");
          break;
        }
      }
      if (copy !== "SWAP_AND_SEE") expect(k.phase).toBe("TURN_START");
    });
  }

  it("rejects copying a command not in the discard pile, ITS_UP_TO_YOU itself and THIEF", () => {
    const s = setup("SEE_OWN");
    expectFail(s, 0, copies.PEEK_OTHER, "cannot copy");
    expectFail(s, 0, { type: "RESOLVE_COMMAND", params: { command: "ITS_UP_TO_YOU", copyCommand: "ITS_UP_TO_YOU" as never, slot: 0 } as never }, "cannot copy");
    // Fix the whole discard pile so no copyable command is in it, whatever the initial deal was.
    const t = { ...startCommand("ITS_UP_TO_YOU", { discardTop: cid("THIEF") }), discardPile: [cid("THIEF"), cid("ITS_UP_TO_YOU")] };
    expectFail(t, 0, { type: "RESOLVE_COMMAND", params: { command: "ITS_UP_TO_YOU", copyCommand: "THIEF" as never, slot: 0 } as never }, "cannot copy");
    expect(getLegalActions(t, 0)).toEqual([{ type: "SKIP_COMMAND" }]);
  });
  it("applies the copied command's own validation", () => {
    expectFail(setup("PEEK_OTHER"), 0, resolve({ command: "ITS_UP_TO_YOU", copyCommand: "PEEK_OTHER", targetPlayer: 0, slot: 0 }), "another player");
  });
  it("a command card thrown by WIPEOUT earlier can be copied (it is a command in the discard pile)", () => {
    const s = startCommand("ITS_UP_TO_YOU", { discardTop: cid("MESS_UP") });
    expect(getLegalActions(s, 0).filter((a) => a.type === "RESOLVE_COMMAND").length).toBeGreaterThan(0);
  });
});

describe("every enumerated legal action is accepted", () => {
  const cmds = ["SEE_OWN", "PEEK_OTHER", "EXCHANGE", "WIPEOUT", "TAKE_A_ROUND", "MESS_UP", "GIVE_ONLY", "SWAP_AND_SEE"];
  for (const c of cmds) {
    it(c, () => {
      const s = startCommand(c);
      const legal = getLegalActions(s, 0);
      expect(legal.length).toBeGreaterThan(1);
      for (const a of legal) {
        const before = JSON.stringify(s);
        const r = step(s, 0, a);
        expect(r).toBeTruthy();
        expect(JSON.stringify(s)).toBe(before);
      }
    });
  }
  it("SWAP_AND_SEE decision actions are all accepted too", () => {
    const s = step(startCommand("SWAP_AND_SEE"), 0, resolve({ command: "SWAP_AND_SEE" }));
    for (const a of getLegalActions(s, 0)) {
      const before = JSON.stringify(s);
      expect(step(s, 0, a)).toBeTruthy();
      expect(JSON.stringify(s)).toBe(before);
    }
  });
});

describe("temporary reveals (hands stay face down)", () => {
  const faceDown = (s: ReturnType<typeof startCommand>, viewer: number): boolean =>
    getPlayerView(s, viewer).hands.flat().every((x) => x.hidden);

  it("SEE_OWN: the look is a reveal for the actor only, the hand stays face down, the next action clears it", () => {
    const k = step(startCommand("SEE_OWN"), 0, resolve({ command: "SEE_OWN", slot: 2 }));
    expect(faceDown(k, 0)).toBe(true);
    expect(getPlayerView(k, 0).reveals.map((r) => [r.player, r.slot, r.source])).toEqual([[0, 2, "SEE_OWN"]]);
    expect(getPlayerView(k, 1).reveals).toEqual([]);
    const next = step(k, 1, { type: "DRAW" });
    expect(getPlayerView(next, 0).reveals).toEqual([]);
    expect(faceDown(next, 0)).toBe(true);
  });
  it("PEEK_OTHER: the actor gets the other player's card as a reveal and nobody else does", () => {
    const k = step(startCommand("PEEK_OTHER"), 0, resolve({ command: "PEEK_OTHER", targetPlayer: 1, slot: 3 }));
    expect(faceDown(k, 0)).toBe(true);
    expect(getPlayerView(k, 0).reveals.map((r) => [r.player, r.slot, r.source])).toEqual([[1, 3, "PEEK_OTHER"]]);
    expect(getPlayerView(k, 1).reveals).toEqual([]);
    expect(getPlayerView(k, 2).reveals).toEqual([]);
  });
  it("TAKE_A_ROUND: one reveal per picked card, hands stay face down, cleared by the next action", () => {
    const k = step(
      startCommand("TAKE_A_ROUND"),
      0,
      resolve({ command: "TAKE_A_ROUND", picks: [{ player: 0, slot: 3 }, { player: 1, slot: 2 }, { player: 2, slot: 1 }] }),
    );
    expect(faceDown(k, 0)).toBe(true);
    expect(getPlayerView(k, 0).reveals.map((r) => [r.player, r.slot])).toEqual([[0, 3], [1, 2], [2, 1]]);
    expect(getPlayerView(step(k, 1, { type: "DRAW" }), 0).reveals).toEqual([]);
  });
});
