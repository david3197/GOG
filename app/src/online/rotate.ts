import type { Action, GameEvent, PlayerView } from 'gog-engine';

/**
 * The UI always draws the local player at seat 0. In an online room the engine seats are absolute (the host is
 * 0, the others follow), so everything a player receives is turned so that they are seat 0, and everything
 * they send is turned back. Pure functions, tested for a round trip.
 */
export const rot = (seat: number, me: number, n: number): number => (seat - me + n) % n;
export const unrot = (seat: number, me: number, n: number): number => (seat + me) % n;

type SeatMap = (seat: number) => number;

/** out[map(i)] = arr[i]: a per-seat array, turned. */
function turnArray<T>(arr: readonly T[], map: SeatMap): T[] {
  const out = new Array<T>(arr.length);
  arr.forEach((v, i) => {
    out[map(i)] = v;
  });
  return out;
}

const SEAT_KEYS = ['player', 'actor', 'targetPlayer', 'caller', 'suspect', 'startingPlayer', 'thiefHolder', 'thiefSuspect'];
const SEAT_LISTS = ['winners', 'finalTurns'];
const SEAT_ARRAYS = ['scores', 'totals', 'penalties', 'handValues'];

function turnData(data: Record<string, unknown>, map: SeatMap): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  for (const k of SEAT_KEYS) if (typeof out[k] === 'number') out[k] = map(out[k] as number);
  for (const k of SEAT_LISTS) if (Array.isArray(out[k])) out[k] = (out[k] as number[]).map(map);
  for (const k of SEAT_ARRAYS) if (Array.isArray(out[k])) out[k] = turnArray(out[k] as unknown[], map);
  if (Array.isArray(out.picks)) out.picks = (out.picks as { player: number }[]).map((p) => ({ ...p, player: map(p.player) }));
  return out;
}

export function rotateView(view: PlayerView, me: number): PlayerView {
  const n = view.config.playerCount;
  const map: SeatMap = (s) => rot(s, me, n);
  const opt = (v: number | null): number | null => (v === null ? null : map(v));
  return {
    ...view,
    viewer: map(view.viewer),
    startingPlayer: map(view.startingPlayer),
    currentPlayer: map(view.currentPlayer),
    hands: turnArray(view.hands, map),
    pending: view.pending ? { ...view.pending, actor: map(view.pending.actor) } : null,
    caller: opt(view.caller),
    finalTurnQueue: view.finalTurnQueue.map(map),
    penalties: turnArray(view.penalties, map),
    totals: turnArray(view.totals, map),
    winners: view.winners.map(map),
    reveals: view.reveals.map((r) => ({ ...r, player: map(r.player) })),
    history: view.history.map((r) => ({
      ...r,
      scores: turnArray(r.scores, map),
      handValues: turnArray(r.handValues, map),
      penalties: turnArray(r.penalties, map),
      winners: r.winners.map(map),
      thiefHolder: opt(r.thiefHolder),
      thiefSuspect: opt(r.thiefSuspect),
      caller: opt(r.caller),
    })),
  };
}

export function rotateEvent(e: GameEvent, me: number, n: number): GameEvent {
  return { ...e, data: turnData(e.data as Record<string, unknown>, (s) => rot(s, me, n)) } as GameEvent;
}

function mapAction(a: Action, map: SeatMap): Action {
  if (a.type === 'GUESS_THIEF') return { ...a, suspect: map(a.suspect) };
  if (a.type === 'RESOLVE_COMMAND') {
    const params = { ...(a.params as unknown as Record<string, unknown>) };
    if (typeof params.targetPlayer === 'number') params.targetPlayer = map(params.targetPlayer);
    if (Array.isArray(params.picks)) params.picks = (params.picks as { player: number }[]).map((p) => ({ ...p, player: map(p.player) }));
    return { ...a, params: params as unknown as typeof a.params };
  }
  return a;
}

/** An action the engine offers to seat `me`, as the player (who sees themselves as seat 0) should see it. */
export const rotateAction = (a: Action, me: number, n: number): Action => mapAction(a, (s) => rot(s, me, n));
/** An action chosen by the player (seat 0 is themselves), as the engine must receive it. */
export const unrotateAction = (a: Action, me: number, n: number): Action => mapAction(a, (s) => unrot(s, me, n));
