import { getCard } from "./cards";
import { totalScores } from "./scoring";
import type { GameEvent, GameState, PlayerId, PlayerView, VisibleSlot } from "./types";

/**
 * Builds what `viewer` is allowed to see. Unknown cards become {hidden:true}.
 * Never exposes the RNG state, the draw pile order or other players' knowledge.
 * Hands are fully revealed once a round is over (ROUND_OVER / GAME_OVER).
 */
export function getPlayerView(state: GameState, viewer: PlayerId): PlayerView {
  const revealAll = state.phase === "ROUND_OVER" || state.phase === "GAME_OVER";
  const hands: VisibleSlot[][] = state.hands.map((hand) =>
    hand.map((slot): VisibleSlot =>
      revealAll || slot.knownBy.includes(viewer)
        ? { hidden: false, card: { ...getCard(slot.cardId) } }
        : { hidden: true },
    ),
  );
  let drawn: PlayerView["drawn"] = null;
  if (state.drawn) {
    drawn = state.drawn.by === viewer ? { ...getCard(state.drawn.cardId) } : { hidden: true };
  }
  let pending: PlayerView["pending"] = null;
  if (state.pending) {
    pending = { command: state.pending.command, actor: state.pending.actor, step: state.pending.step };
  }
  return {
    viewer,
    config: {
      playerCount: state.config.playerCount,
      totalRounds: state.config.totalRounds,
      failedMatchPenalty: state.config.failedMatchPenalty,
      thiefRule: state.config.thiefRule,
    },
    phase: state.phase,
    round: state.round,
    startingPlayer: state.startingPlayer,
    currentPlayer: state.currentPlayer,
    hands,
    drawPileCount: state.drawPile.length,
    discardPile: state.discardPile.map((id) => ({ ...getCard(id) })),
    drawn,
    pending,
    caller: state.caller,
    finalTurnQueue: state.finalTurnQueue.slice(),
    penalties: state.penalties.slice(),
    history: JSON.parse(JSON.stringify(state.history)) as PlayerView["history"],
    totals: totalScores(state),
    winners: state.winners.slice(),
  };
}

/** Filters an event log to the events `playerId` may see. Send each client only these. */
export function eventsVisibleTo(events: GameEvent[], playerId: PlayerId): GameEvent[] {
  return events.filter((e) => e.visibleTo === "all" || e.visibleTo.includes(playerId));
}
