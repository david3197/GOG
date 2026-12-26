import type { Rect } from '../layout';

/** Timing of every card move. Pure numbers, so it can be tested without the animation library. */
// Measured on the reference recording: a card flight lasts 600 to 850 ms, with a pause of half a second
// to a second before the next step.
export const MOVE_NEAR_MS = 600;
export const MOVE_FAR_MS = 1000;
export const FLIP_MS = 450;

/** Duration of a move of `distance` px: about 600 ms next to its start, up to 1000 ms across the table. */
export function moveMs(distance: number): number {
  const d = Math.max(0, distance);
  return Math.round(Math.min(MOVE_FAR_MS, MOVE_NEAR_MS + d * 0.9));
}

export function rectDistance(a: Rect, b: Rect): number {
  return Math.hypot(b.x + b.w / 2 - (a.x + a.w / 2), b.y + b.h / 2 - (a.y + a.h / 2));
}
