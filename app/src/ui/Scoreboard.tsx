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

/** Final standings, lowest total first. */
export function buildStandings(view: PlayerView, t: Translate): string[] {
  const order = view.totals.map((score, seat) => ({ score, seat })).sort((a, b) => a.score - b.score || a.seat - b.seat);
  return order.map((o, i) => t('score.standing', { rank: i + 1, name: seatName(o.seat, t), score: o.score }));
}

export function Scoreboard({ view, t, final }: { view: PlayerView; t: Translate; final: boolean }): React.JSX.Element {
  const { header, rows, thiefLines } = buildScoreRows(view, t);
  return (
    <View style={{ gap: 6 }}>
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
