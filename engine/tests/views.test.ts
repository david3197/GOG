import { describe, expect, it } from "vitest";
import { createGame, eventsVisibleTo, getActingPlayer, getBotView, getLegalActions, getPlayerView } from "../src/index";
import type { GameState, PlayerId } from "../src/index";
import { act, baseState, cid, nid, step } from "./helpers";

function allowedIds(s: GameState, viewer: PlayerId): Set<string> {
  const ok = new Set<string>(s.discardPile);
  for (const r of s.reveals ?? []) if (r.viewer === viewer) ok.add(r.cardId);
  if (s.drawn?.by === viewer) ok.add(s.drawn.cardId);
  return ok;
}

function allIds(s: GameState): string[] {
  return [...s.drawPile, ...s.discardPile, ...s.hands.flatMap((h) => h.map((x) => x.cardId)), ...(s.drawn ? [s.drawn.cardId] : [])];
}

function assertNoLeak(s: GameState): void {
  for (let viewer = 0; viewer < s.config.playerCount; viewer++) {
    const json = JSON.stringify(getPlayerView(s, viewer));
    const ok = allowedIds(s, viewer);
    for (const id of allIds(s)) {
      if (!ok.has(id)) expect(json).not.toContain(`"${id}"`);
    }
    expect(json).not.toContain("rngState");
    expect(json).not.toContain("knownBy");
    expect(JSON.parse(json)).not.toHaveProperty("drawPile");
  }
}

describe("getPlayerView", () => {
  it("deals every hand face down; the two start cards come as a temporary INITIAL_PEEK reveal", () => {
    const s = createGame({ playerCount: 3, seed: 11 });
    const v = getPlayerView(s, 1);
    expect(v.hands.every((h) => h.every((x) => x.hidden))).toBe(true);
    expect(v.reveals.map((r) => [r.player, r.slot, r.source])).toEqual([[1, 0, "INITIAL_PEEK"], [1, 1, "INITIAL_PEEK"]]);
    expect(v.reveals[0]!.card.id).toBe(s.hands[1]![0]!.cardId);
    expect(v.discardPile.map((c) => c.id)).toEqual(s.discardPile);
    // The engine still remembers them: the bot's own view shows what it has seen.
    expect(getBotView(s, 1).hands[1]!.map((x) => x.hidden)).toEqual([false, false, true, true]);
    expect(getBotView(s, 1).hands[0]!.every((x) => x.hidden)).toBe(true);
  });
  it("reveals are gone after the next action and the hand is still face down", () => {
    let s = baseState();
    s = step(s, 0, { type: "DRAW" });
    expect(getPlayerView(s, 0).reveals).toEqual([]);
    expect(getPlayerView(s, 0).hands.flat().every((x) => x.hidden)).toBe(true);
  });
  it("never leaks unknown card ids (JSON check) at the start", () => {
    for (const seed of [1, 2, 3]) assertNoLeak(createGame({ playerCount: 4, seed }));
  });
  it("never leaks during a drawn decision, a pending command and after a failed match", () => {
    let s = baseState({}, { drawTop: cid("PEEK_OTHER") });
    s = step(s, 0, { type: "DRAW" });
    assertNoLeak(s);
    expect(getPlayerView(s, 0).drawn).toMatchObject({ id: cid("PEEK_OTHER") });
    expect(getPlayerView(s, 1).drawn).toEqual({ hidden: true });
    s = step(s, 0, { type: "DISCARD_DRAWN" });
    assertNoLeak(s);
    s = step(s, 0, { type: "RESOLVE_COMMAND", params: { command: "PEEK_OTHER", targetPlayer: 1, slot: 3 } });
    assertNoLeak(s);
    const view0 = getPlayerView(s, 0);
    expect(view0.hands[1]![3]).toEqual({ hidden: true });
    expect(view0.reveals.map((r) => [r.player, r.slot, r.card.id, r.source])).toEqual([[1, 3, nid(4), "PEEK_OTHER"]]);
    expect(getPlayerView(s, 2).reveals).toEqual([]);
    expect(getBotView(s, 0).hands[1]![3]).toMatchObject({ hidden: false });

    s = step(s, 1, { type: "MATCH", slotIndex: 1 });
    assertNoLeak(s);
    const failed = getPlayerView(s, 2).reveals.find((r) => r.source === "MATCH_FAILED");
    expect(failed?.card.id).toBe(nid(2));
  });
  it("SWAP_AND_SEE shows the actor every one of their own cards, and nobody else's", () => {
    let s = baseState({}, { drawTop: cid("SWAP_AND_SEE") });
    s = step(step(s, 0, { type: "DRAW" }), 0, { type: "DISCARD_DRAWN" });
    s = step(s, 0, { type: "RESOLVE_COMMAND", params: { command: "SWAP_AND_SEE" } });
    assertNoLeak(s);
    const v0 = getPlayerView(s, 0);
    expect(v0.hands[0]!.every((slot) => slot.hidden)).toBe(true);
    expect(v0.reveals.filter((r) => r.source === "SWAP_AND_SEE").map((r) => r.slot)).toEqual([0, 1, 2, 3]);
    expect(getPlayerView(s, 1).reveals).toEqual([]);
    expect(getPlayerView(s, 0).pending).toEqual({ command: "SWAP_AND_SEE", actor: 0, step: "SWAP_DECISION" });
  });
  it("keeps a card taken from the discard pile face down, but the bots remember it", () => {
    const s = step(baseState(), 0, { type: "TAKE_DISCARD", slotIndex: 3 });
    for (const viewer of [0, 1, 2]) {
      expect(getPlayerView(s, viewer).hands[0]![3]).toEqual({ hidden: true });
      const slot = getBotView(s, viewer).hands[0]![3]!;
      expect(slot.hidden === false && slot.card.id).toBe(nid(5, 2));
    }
    assertNoLeak(s);
  });
  it("never leaks along a random-ish playthrough", () => {
    let s = createGame({ playerCount: 3, seed: 77 });
    for (let i = 0; i < 40 && s.phase !== "ROUND_OVER" && s.phase !== "GAME_OVER"; i++) {
      assertNoLeak(s);
      const actor = s.phase === "THIEF_GUESS" ? (s.caller as PlayerId) : s.currentPlayer;
      const legal = getLegalActions(s, actor).filter((a) => a.type !== "CALL_READY");
      const a = legal[(i * 7) % legal.length]!;
      s = step(s, actor, a);
    }
  });
  it("reveals every hand when the round is over", () => {
    // Deterministic: the round ends as soon as the last final turn is played.
    let s = baseState({}, {});
    s = step(s, 0, { type: "CALL_READY" });
    s = step(s, 1, { type: "TAKE_DISCARD", slotIndex: 0 });
    s = step(s, 2, { type: "TAKE_DISCARD", slotIndex: 0 });
    expect(s.phase).toBe("ROUND_OVER");
    expect(getPlayerView(s, 0).hands.flat().every((x) => !x.hidden)).toBe(true);
  });
  it("never exposes the seed or the RNG state, for 5 seeds and every phase reached", () => {
    for (const seed of [1, 7, 42, 1000, 987654321]) {
      let s = createGame({ playerCount: 3, totalRounds: 2, seed });
      const check = (): void => {
        for (let p = 0; p < s.config.playerCount; p++) {
          const json = JSON.stringify(getPlayerView(s, p));
          expect(json).not.toContain('"seed"');
          expect(json).not.toContain("rngState");
        }
      };
      check();
      for (let i = 0; i < 60 && s.phase !== "GAME_OVER"; i++) {
        const actor = getActingPlayer(s);
        if (actor === null) {
          s = step(s, 0, { type: "START_NEXT_ROUND" });
        } else {
          const legal = getLegalActions(s, actor);
          s = step(s, actor, legal[i % legal.length]!);
        }
        check();
      }
    }
  });
});

describe("eventsVisibleTo", () => {
  it("keeps CARD_DRAWN for the drawer only and CARD_DISCARDED for everyone", () => {
    const s = baseState();
    const drawn = act(s, 0, { type: "DRAW" });
    const cardDrawn = drawn.events.find((e) => e.type === "CARD_DRAWN")!;
    expect(eventsVisibleTo([cardDrawn], 0)).toEqual([cardDrawn]);
    expect(eventsVisibleTo([cardDrawn], 1)).toEqual([]);
    expect(eventsVisibleTo([cardDrawn], 2)).toEqual([]);
    const discarded = act(drawn.state, 0, { type: "DISCARD_DRAWN" }).events.find((e) => e.type === "CARD_DISCARDED")!;
    for (const p of [0, 1, 2]) expect(eventsVisibleTo([discarded], p)).toEqual([discarded]);
  });
});
