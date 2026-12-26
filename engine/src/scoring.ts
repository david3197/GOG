import { getCard } from "./cards";
import type { GameEvent, GameState, PlayerId, RoundResult, ThiefRule } from "./types";

export function handValue(s: GameState, player: PlayerId): number {
  return s.hands[player]!.reduce((sum, slot) => sum + getCard(slot.cardId).value, 0);
}

export function lowestPlayers(scores: readonly number[]): PlayerId[] {
  const min = Math.min(...scores);
  return scores.flatMap((v, i) => (v === min ? [i] : []));
}

export function totalScores(s: GameState): number[] {
  const totals = new Array<number>(s.config.playerCount).fill(0);
  for (const r of s.history) r.scores.forEach((v, i) => (totals[i] = (totals[i] ?? 0) + v));
  return totals;
}

// ---------------------------------------------------------------------------
// THIEF RULE (Demas, the penitent thief): the only place that defines it.
//
// David's rule, confirmed on Dec 11, 2026: at the end of the round, before anything is
// revealed, the player who called GOG may name whoever he thinks is holding Demas, or pass.
//   - right guess: nothing happens, the scores stay as they are;
//   - wrong guess, or no guess at all (pass): the holder and the caller trade their round scores.
// The guess is optional, so the caller always has to answer: guess a player, or pass.
// Nothing happens when the caller holds Demas himself, or when the card is in the discard
// pile or still in the pack. The alternative readings of his first sentence are kept as
// switches: "swap" trades the scores with no guess, "adopt" gives the caller's numbers to
// the holder with no guess. To change the rule, edit only the functions below.
// ---------------------------------------------------------------------------

/** Player holding the THIEF in hand, or null if it is not in any hand. */
export function findThiefHolder(s: GameState): PlayerId | null {
  for (let p = 0; p < s.config.playerCount; p++) {
    if (s.hands[p]!.some((slot) => getCard(slot.cardId).command === "THIEF")) return p;
  }
  return null;
}

/**
 * True if the thief rule is in force at this table at all. David's rule: it is cancelled in every
 * two-player game and in every game against the bot (`thiefRule: "off"`), so Demas is then just a
 * 10-point card.
 */
export function thiefRuleInForce(s: GameState): boolean {
  return s.config.thiefRule !== "off" && s.config.playerCount > 2;
}

/** True if the round must pause for a GUESS_THIEF action before it is scored. */
export function thiefGuessRequired(s: GameState): boolean {
  if (!thiefRuleInForce(s) || s.config.thiefRule !== "swapWithGuess") return false;
  const holder = findThiefHolder(s);
  return holder !== null && s.caller !== null && holder !== s.caller;
}

/**
 * Applies the thief outcome to the base round scores. Returns the new scores and whether
 * anything changed. `suspect` is the caller's guess, or null when no guess was asked for.
 */
export function applyThiefRule(
  baseScores: readonly number[],
  holder: PlayerId | null,
  caller: PlayerId | null,
  rule: ThiefRule,
  suspect: PlayerId | null,
): { scores: number[]; applied: boolean } {
  const scores = baseScores.slice();
  if (holder === null || caller === null || holder === caller) return { scores, applied: false };
  const holderScore = baseScores[holder] as number;
  const callerScore = baseScores[caller] as number;
  if (rule === "swapWithGuess" && suspect === holder) return { scores, applied: false }; // right guess: nothing moves
  if (rule === "adopt") {
    if (holderScore === callerScore) return { scores, applied: false };
    scores[holder] = callerScore;
    return { scores, applied: true };
  }
  if (holderScore === callerScore) return { scores, applied: false };
  scores[holder] = callerScore;
  scores[caller] = holderScore;
  return { scores, applied: true };
}

// ---------------------------------------------------------------------------

/** Closes the round: computes scores, stores the result, moves to ROUND_OVER or GAME_OVER. */
export function finalizeRound(s: GameState, suspect: PlayerId | null = null): GameEvent[] {
  const n = s.config.playerCount;
  const handValues = Array.from({ length: n }, (_, p) => handValue(s, p));
  const penalties = s.penalties.slice();
  const base = handValues.map((v, p) => v + (penalties[p] ?? 0));
  const holder = thiefRuleInForce(s) ? findThiefHolder(s) : null;
  const { scores, applied } = applyThiefRule(base, holder, s.caller, s.config.thiefRule, suspect);
  // A caller who does not have the lowest score pays for it: their score counts twice this round.
  let callerDoubled = false;
  if (s.caller !== null) {
    const mine = scores[s.caller] as number;
    if (scores.some((v, p) => p !== s.caller && v < mine) && mine > 0) {
      scores[s.caller] = mine * 2;
      callerDoubled = true;
    }
  }
  // A pass only exists when the question was actually asked (another player holds the thief).
  const asked =
    holder !== null &&
    s.caller !== null &&
    holder !== s.caller &&
    s.config.thiefRule === "swapWithGuess" &&
    thiefRuleInForce(s);
  const passed = asked && suspect === null;
  const result: RoundResult = {
    round: s.round,
    scores,
    handValues,
    penalties,
    winners: lowestPlayers(scores),
    thiefHolder: holder,
    thiefSuspect: suspect,
    thiefPassed: passed,
    thiefApplied: applied,
    caller: s.caller,
    callerDoubled,
  };
  s.history.push(result);
  s.drawn = null;
  s.pending = null;
  const events: GameEvent[] = [{ type: "ROUND_ENDED", visibleTo: "all", data: { ...result } }];
  if (s.round >= s.config.totalRounds) {
    s.phase = "GAME_OVER";
    s.winners = lowestPlayers(totalScores(s));
    events.push({ type: "GAME_ENDED", visibleTo: "all", data: { totals: totalScores(s), winners: s.winners } });
  } else {
    s.phase = "ROUND_OVER";
  }
  return events;
}
