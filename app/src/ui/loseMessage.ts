import type { PlayerView } from 'gog-engine';

/**
 * The "you took a step nearer to Jesus" message: shown on the game-over sheet when the human (seat 0) is not a
 * winner and opened Know more for at least one card during this game.
 */
export function shouldShowLoseMessage(
  view: Pick<PlayerView, 'phase' | 'winners'>,
  openedCount: number,
  human = 0,
): boolean {
  return view.phase === 'GAME_OVER' && !view.winners.includes(human) && openedCount > 0;
}
