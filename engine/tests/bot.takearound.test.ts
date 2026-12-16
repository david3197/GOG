import { describe, expect, it } from "vitest";
import { chooseBotAction } from "../src/bot/choose";
import { getLegalActions, getPlayerView } from "../src/index";
import type { Action, GameState, PlayerView, RngState } from "../src/index";
import type { BotLevel } from "../src/bot/types";
import { seedToRngState } from "../src/rng";
import { DEFAULT_HANDS, nid, startCommand } from "./helpers";

type Resolve = Extract<Action, { type: "RESOLVE_COMMAND" }>;

const HANDS = { 0: DEFAULT_HANDS[0]!, 1: DEFAULT_HANDS[1]!, 2: DEFAULT_HANDS[2]! };

/** A 3-player state at COMMAND_PENDING with a pending TAKE_A_ROUND for player 0. */
function pendingTakeARound(hands = HANDS): GameState {
  const state = startCommand("TAKE_A_ROUND", { hands });
  expect(state.phase).toBe("COMMAND_PENDING");
  expect(state.pending?.command).toBe("TAKE_A_ROUND");
  return state;
}

function rng(i: number): RngState {
  return seedToRngState(i + 1);
}

function isHiddenFor(view: PlayerView, player: number, slot: number): boolean {
  const s = view.hands[player]?.[slot];
  return !s || s.hidden;
}

function picksOf(action: Resolve): { player: number; slot: number }[] {
  const p = action.params;
  if (p.command !== "TAKE_A_ROUND") throw new Error("not a TAKE_A_ROUND resolve");
  return p.picks;
}

const LEVELS: BotLevel[] = ["medium", "hard"];
const RUNS = 40;

describe("bot.takearound: TAKE_A_ROUND reveals something new", () => {
  for (const level of LEVELS) {
    it(`${level} always picks at least one card it cannot see yet`, () => {
      const state = pendingTakeARound();
      const view = getPlayerView(state, 0);
      expect(isHiddenFor(view, 0, 0)).toBe(false);
      expect(isHiddenFor(view, 0, 1)).toBe(false);
      expect(isHiddenFor(view, 0, 2)).toBe(true);
      expect(isHiddenFor(view, 0, 3)).toBe(true);
      const legal = getLegalActions(state, 0);
      let resolved = 0;
      for (let i = 0; i < RUNS; i++) {
        const decision = chooseBotAction({ view, legalActions: legal, level, rngState: rng(i) });
        expect(legal).toContainEqual(decision.action);
        if (decision.action.type !== "RESOLVE_COMMAND") continue; // the small random mistake roll
        resolved += 1;
        const picks = picksOf(decision.action);
        expect(picks.some((pick) => isHiddenFor(view, pick.player, pick.slot))).toBe(true);
      }
      expect(resolved).toBeGreaterThanOrEqual(RUNS - 8);
    });
  }

  it("with one hidden own card it still picks a hidden opponent card", () => {
    const hands = {
      ...HANDS,
      0: [
        [nid(5), [0]],
        [nid(6), [0]],
        [nid(7), [0]],
        [nid(8), []],
      ] as (string | [string, number[]])[],
    };
    const state = pendingTakeARound(hands as typeof HANDS);
    const view = getPlayerView(state, 0);
    expect(view.hands[0]!.filter((slot) => slot.hidden).length).toBe(1);
    const legal = getLegalActions(state, 0);
    let resolved = 0;
    for (let i = 0; i < RUNS; i++) {
      const decision = chooseBotAction({ view, legalActions: legal, level: "hard", rngState: rng(i) });
      expect(legal).toContainEqual(decision.action);
      if (decision.action.type !== "RESOLVE_COMMAND") continue;
      resolved += 1;
      const picks = picksOf(decision.action);
      const opponentHidden = picks.filter((pick) => pick.player !== 0 && isHiddenFor(view, pick.player, pick.slot));
      expect(opponentHidden.length).toBeGreaterThanOrEqual(1);
    }
    expect(resolved).toBeGreaterThan(0);
  });
});
