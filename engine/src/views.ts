import { getCard } from "./cards";
import { totalScores } from "./scoring";
import type { GameEvent, GameState, PlayerId, PlayerView, VisibleSlot } from "./types";

/**
 * Builds what `viewer` is allowed to see. Unknown cards become {hidden:true}.
 * Never exposes the RNG state, the draw pile order or other players' knowledge.
 * Hands are fully revealed once a round is over (ROUND_OVER / GAME_OVER).
 */
export function getPlayerView(state: GameState, viewer: PlayerId): PlayerView {
  return buildView(state, viewer, false);
}

/**
 * The view a bot reasons with: the same as getPlayerView, but every card the bot remembers is face up in
 * `hands`. The memory (knownBy) is the bot's, so this never shows more than the bot has actually seen.
 * Humans and clients must use getPlayerView, which keeps hands face down during play.
 */
export function getBotView(state: GameState, viewer: PlayerId): PlayerView {
  return buildView(state, viewer, true);
}

function buildView(state: GameState, viewer: PlayerId, withMemory: boolean): PlayerView {
  const revealAll = state.phase === "ROUND_OVER" || state.phase === "GAME_OVER";
  const hands: VisibleSlot[][] = state.hands.map((hand) =>
    hand.map((slot): VisibleSlot =>
      revealAll || (withMemory && slot.knownBy.includes(viewer))
        ? { hidden: false, card: { ...getCard(slot.cardId) } }
        : { hidden: true },
    ),
  );
  const reveals = (state.reveals ?? [])
    .filter((r) => r.viewer === viewer)
    .map((r) => ({ seq: r.seq, player: r.player, slot: r.slot, card: { ...getCard(r.cardId) }, source: r.source }));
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
    reveals,
    config: {
      playerCount: state.config.playerCount,
      totalRounds: state.config.totalRounds,
      failedMatchPenalty: state.config.failedMatchPenalty,
      thiefRule: state.config.thiefRule,
      minTurnsBeforeCall: state.config.minTurnsBeforeCall,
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
