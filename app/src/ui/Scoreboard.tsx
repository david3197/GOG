import React from 'react';
import { View } from 'react-native';
import type { PlayerView } from 'gog-engine';
import { colors } from '../theme';
import { AppText } from './AppText';
import type { Translate } from './eventText';
import { seatName } from './eventText';

/** Pure data for the scoreboard, so it can be tested without rendering. */
export interface ScoreRow {
  label: string;
  cells: string[];
}

export function buildScoreRows(view: PlayerView, t: Translate): { header: string[]; rows: ScoreRow[]; thiefLines: string[] } {
  const n = view.config.playerCount;
  const header = Array.from({ length: n }, (_, i) => seatName(i, t));
  const rows: ScoreRow[] = view.history.map((r) => ({
    label: t('score.round', { round: r.round }),
    cells: r.scores.map((s, i) => {
      const pen = r.penalties[i] ?? 0;
      return pen > 0 ? `${s} (${t('score.penalty', { n: pen })})` : String(s);
    }),
  }));
  rows.push({ label: t('score.total'), cells: view.totals.map(String) });
  const thiefLines = view.history.map((r) => {
    const round = t('score.round', { round: r.round });
    if (r.thiefHolder === null || r.caller === null) return `${round}: ${t('score.thiefNone')}`;
    const key = r.thiefPassed ? 'score.thiefPassed' : r.thiefApplied ? 'score.thiefWrong' : 'score.thiefRight';
    return `${round}: ${t(key, {
      caller: seatName(r.caller, t),
      suspect: r.thiefSuspect === null ? seatName(r.caller, t) : seatName(r.thiefSuspect, t),
      holder: seatName(r.thiefHolder, t),
    })}`;
  });
  return { header, rows, thiefLines };
}

/** One player's line in the end-of-round summary. */
export interface SummaryEntry {
  seat: number;
  name: string;
  /** Cumulative total over every round so far: the primary number. Lower is better. */
  total: number;
  /** This round's own score (secondary, shown as +N). Null before any round has been scored. */
  roundScore: number | null;
  /** Holds the lowest cumulative total (ties share the mark). */
  leader: boolean;
  roundWinner: boolean;
}

/**
 * The end-of-round summary: cumulative totals first (lowest on top), this round's score beside each,
 * the leader marked, and who won the round. Pure data, no rendering.
 */
export function buildRoundSummary(view: PlayerView, t: Translate): { entries: SummaryEntry[]; roundWinnerText: string | null } {
  const last = view.history[view.history.length - 1];
  const best = Math.min(...view.totals);
  const entries = view.totals
    .map((total, seat): SummaryEntry => ({
      seat,
      name: seatName(seat, t),
      total,
      roundScore: last ? (last.scores[seat] ?? 0) : null,
      leader: total === best,
      roundWinner: !!last && last.winners.includes(seat),
    }))
    .sort((a, b) => a.total - b.total || a.seat - b.seat);
  const roundWinnerText = last
    ? t('score.roundWinner', { round: last.round, names: last.winners.map((w) => seatName(w, t)).join(', ') })
    : null;
  return { entries, roundWinnerText };
}

/** Final standings, lowest total first. */
export function buildStandings(view: PlayerView, t: Translate): string[] {
  const order = view.totals.map((score, seat) => ({ score, seat })).sort((a, b) => a.score - b.score || a.seat - b.seat);
  return order.map((o, i) => t('score.standing', { rank: i + 1, name: seatName(o.seat, t), score: o.score }));
}

export function Scoreboard({ view, t, final }: { view: PlayerView; t: Translate; final: boolean }): React.JSX.Element {
  const { header, rows, thiefLines } = buildScoreRows(view, t);
  const summary = buildRoundSummary(view, t);
  return (
    <View style={{ gap: 6 }}>
      {summary.roundWinnerText ? (
        <AppText style={{ fontWeight: '800', color: colors.accent }}>{summary.roundWinnerText}</AppText>
      ) : null}
      {summary.entries.map((e) => (
        <View key={e.seat} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText style={{ width: 22, fontSize: 16 }}>{e.leader ? '🏆' : ''}</AppText>
          <AppText style={{ flex: 1, fontWeight: e.leader ? '800' : '600' }}>
            {e.name}
            {e.leader ? ` · ${t('score.leader')}` : ''}
          </AppText>
          <AppText style={{ fontSize: 22, fontWeight: '900', minWidth: 44, textAlign: 'center' }}>{e.total}</AppText>
          {e.roundScore !== null ? (
            <AppText style={{ fontSize: 12, color: colors.textMuted, minWidth: 40 }}>{t('score.thisRound', { n: e.roundScore })}</AppText>
          ) : null}
        </View>
      ))}
      {final ? (
        <>
          <AppText style={{ fontWeight: '800', color: colors.accent }}>
            {t('score.winners', { names: view.winners.map((w) => seatName(w, t)).join(', ') })}
          </AppText>
          {buildStandings(view, t).map((line) => (
            <AppText key={line}>{line}</AppText>
          ))}
        </>
      ) : null}
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1.3 }} />
        {header.map((h) => (
          <AppText key={h} style={{ flex: 1, fontWeight: '700', textAlign: 'center', fontSize: 12 }}>
            {h}
          </AppText>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row' }}>
          <AppText style={{ flex: 1.3, fontSize: 12, color: colors.textMuted }}>{r.label}</AppText>
          {r.cells.map((c, i) => (
            <AppText key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
              {c}
            </AppText>
          ))}
        </View>
      ))}
      {thiefLines.map((line) => (
        <AppText key={line} style={{ fontSize: 11, color: colors.textMuted }}>
          {line}
        </AppText>
      ))}
    </View>
  );
}
