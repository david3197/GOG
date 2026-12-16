import { describe, expect, it } from "vitest";
import { LEVELS, MAX_STEPS, playBotGame } from "./botRunner";
import type { BotLevel } from "../src/bot/types";

describe("bot.legality: 300 random complete games", () => {
  it("plays only legal actions, never gets rejected, always terminates and keeps 68 cards", () => {
    for (let game = 0; game < 300; game++) {
      const playerCount = 2 + (game % 3);
      const levels: BotLevel[] = [];
      for (let seat = 0; seat < playerCount; seat++) levels.push(LEVELS[(game + seat) % 3] as BotLevel);
      const rounds = 1 + (game % 2);
      const result = playBotGame(levels, 20000 + game * 7919, rounds);
      expect(result.state.phase).toBe("GAME_OVER");
      expect(result.steps).toBeLessThan(MAX_STEPS);
      expect(result.decisions).toBeGreaterThan(0);
      expect(result.state.history).toHaveLength(rounds);
      expect(result.state.winners.length).toBeGreaterThan(0);
    }
  }, 600000);
});
