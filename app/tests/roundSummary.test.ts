import { totalScores } from 'gog-engine';
import type { GameState, PlayerView, RoundResult } from 'gog-engine';
import { translate } from '../src/i18n';
import { buildRoundSummary } from '../src/ui/Scoreboard';

const t = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate('en', key, params);

function round(n: number, scores: number[]): RoundResult {
  const best = Math.min(...scores);
  return {
    round: n,
    scores,
    handValues: scores,
    penalties: scores.map(() => 0),
    winners: scores.flatMap((s, i) => (s === best ? [i] : [])),
    thiefHolder: null,
    thiefSuspect: null,
    thiefPassed: false,
    thiefApplied: false,
    caller: 0,
  } as RoundResult;
}

/** A view after `k` rounds of the fixture. Totals come from the engine's own totalScores. */
function viewAfter(history: RoundResult[]): PlayerView {
  const totals = totalScores({ config: { playerCount: 3 }, history } as unknown as GameState);
  return { config: { playerCount: 3 }, history, totals, winners: [] } as unknown as PlayerView;
}

const R1 = round(1, [10, 4, 7]);
const R2 = round(2, [3, 12, 5]);
const R3 = round(3, [20, 1, 2]);

describe('end of round summary (three round fixture)', () => {
  it('totals accumulate across rounds and this round is the secondary number', () => {
    const one = buildRoundSummary(viewAfter([R1]), t).entries;
    expect(one.map((e) => [e.seat, e.total, e.roundScore])).toEqual([[1, 4, 4], [2, 7, 7], [0, 10, 10]]);
    const two = buildRoundSummary(viewAfter([R1, R2]), t).entries;
    expect(two.map((e) => [e.seat, e.total, e.roundScore])).toEqual([[2, 12, 5], [0, 13, 3], [1, 16, 12]]);
    const three = buildRoundSummary(viewAfter([R1, R2, R3]), t).entries;
    expect(three.map((e) => [e.seat, e.total, e.roundScore])).toEqual([[2, 14, 2], [1, 17, 1], [0, 33, 20]]);
  });

  it('marks the leader (lowest cumulative total), which is not always the round winner', () => {
    const two = buildRoundSummary(viewAfter([R1, R2]), t).entries;
    expect(two.filter((e) => e.leader).map((e) => e.seat)).toEqual([2]);
    expect(two.filter((e) => e.roundWinner).map((e) => e.seat)).toEqual([0]);
  });

  it('says who won the round, and the final winner is the lowest cumulative total', () => {
    const three = buildRoundSummary(viewAfter([R1, R2, R3]), t);
    expect(three.roundWinnerText).toBe('Round 3 winner: Bot 1');
    const totals = viewAfter([R1, R2, R3]).totals;
    expect(three.entries[0]!.total).toBe(Math.min(...totals));
    expect(three.entries[0]!.leader).toBe(true);
  });

  it('ties share the leader mark', () => {
    const tie = buildRoundSummary(viewAfter([round(1, [5, 5, 9])]), t).entries;
    expect(tie.filter((e) => e.leader).map((e) => e.seat)).toEqual([0, 1]);
  });
});
