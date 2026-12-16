import { describe, expect, it } from "vitest";
import type { BotLevel } from "../src/bot/types";
import { LEVELS, ROTATIONS, playBotGame } from "./botRunner";

const GAMES = 20;
const ROUNDS = 5;
const SEED_BASE = 5000;

interface Tally {
  rounds: number;
  total: number;
  wins: number;
}

const empty = (): Tally => ({ rounds: 0, total: 0, wins: 0 });
const avg = (t: Tally): number => t.total / t.rounds;
const winRate = (t: Tally): number => t.wins / t.rounds;
const fmt = (v: number): string => v.toFixed(2).padStart(6);

describe("bot.strength", () => {
  it("hard scores lower than medium, medium lower than easy (300 rounds each)", () => {
    const tally: Record<BotLevel, Tally> = { easy: empty(), medium: empty(), hard: empty() };
    for (const [rotation, levels] of ROTATIONS.entries()) {
      for (let game = 0; game < GAMES; game++) {
        const result = playBotGame(levels, SEED_BASE + game * 131 + rotation * 17, ROUNDS);
        for (const round of result.state.history) {
          for (let seat = 0; seat < levels.length; seat++) {
            const t = tally[levels[seat] as BotLevel];
            t.rounds += 1;
            t.total += round.scores[seat] as number;
            if (round.winners.includes(seat)) t.wins += 1;
          }
        }
      }
    }
    const lines = [
      "strength table (3 players, seats rotated, fixed seeds)",
      "level    rounds   avg round score   round wins",
    ];
    for (const level of LEVELS) {
      const t = tally[level];
      lines.push(`${level.padEnd(8)} ${String(t.rounds).padStart(6)}   ${fmt(avg(t))}            ${(winRate(t) * 100).toFixed(1)}%`);
    }
    console.log(lines.join("\n"));

    expect(tally.easy.rounds).toBeGreaterThanOrEqual(300);
    expect(tally.medium.rounds).toBeGreaterThanOrEqual(300);
    expect(tally.hard.rounds).toBeGreaterThanOrEqual(300);
    expect(avg(tally.hard)).toBeLessThan(avg(tally.medium) - 1);
    expect(avg(tally.medium)).toBeLessThan(avg(tally.easy) - 2);
    expect(winRate(tally.hard)).toBeGreaterThan(winRate(tally.medium));
    expect(winRate(tally.medium)).toBeGreaterThan(winRate(tally.easy));
  }, 600000);

  it("one hard bot against two easy bots wins more than half the rounds", () => {
    const pairings: BotLevel[][] = [
      ["hard", "easy", "easy"],
      ["easy", "hard", "easy"],
      ["easy", "easy", "hard"],
    ];
    const hard = empty();
    const easy = empty();
    for (const [index, levels] of pairings.entries()) {
      for (let game = 0; game < GAMES; game++) {
        const result = playBotGame(levels, SEED_BASE + 4000 + game * 97 + index * 23, ROUNDS);
        for (const round of result.state.history) {
          for (let seat = 0; seat < levels.length; seat++) {
            const t = levels[seat] === "hard" ? hard : easy;
            t.rounds += 1;
            t.total += round.scores[seat] as number;
            if (levels[seat] === "hard" && round.winners.includes(seat)) t.wins += 1;
          }
        }
      }
    }
    const lines = [
      "hard vs two easy (3 players, hard in every seat, fixed seeds)",
      `hard: ${hard.rounds} rounds, avg ${avg(hard).toFixed(2)}, round-win share ${(winRate(hard) * 100).toFixed(1)}%`,
      `easy: ${easy.rounds} rounds, avg ${avg(easy).toFixed(2)}`,
    ];
    console.log(lines.join("\n"));

    expect(avg(hard)).toBeLessThan(avg(easy) - 4);
    expect(winRate(hard)).toBeGreaterThan(0.5);
  }, 600000);
});
