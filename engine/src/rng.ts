import type { RngState } from "./types";

function rotl(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/**
 * Expands a seed into the 128-bit RNG state.
 * A plain number is expanded to four uint32 words with a splitmix-style mixer
 * (murmur3 fmix32 plus a golden-ratio increment, one round per output word).
 * A 4-tuple of uint32 is used directly (copied). Anything else throws RangeError.
 * An all-zero state is rejected: xoshiro128** stays at 0 forever once it reaches 0.
 */
export function seedToRngState(seed: number | RngState): RngState {
  if (Array.isArray(seed)) {
    const valid = seed.length === 4 && seed.every((w) => Number.isInteger(w) && w >= 0 && w <= 0xffffffff);
    if (!valid) throw new RangeError("a tuple seed must contain exactly four uint32 words");
    const tuple: RngState = [seed[0]!, seed[1]!, seed[2]!, seed[3]!];
    if (tuple.every((w) => w === 0)) throw new RangeError("a tuple seed must not be all zero (xoshiro128** gets stuck at 0)");
    return tuple;
  }
  if (typeof seed !== "number" || !Number.isFinite(seed)) {
    throw new RangeError("seed must be a finite number or a 4-tuple of uint32 words");
  }
  let x = Math.trunc(seed) >>> 0;
  const next = (): number => {
    x = (x + 0x9e3779b9) >>> 0;
    let z = x;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  const words: RngState = [next(), next(), next(), next()];
  // A number seed must never expand to the all-zero state; keep it usable instead of throwing.
  if (words.every((w) => w === 0)) words[0] = 1;
  return words;
}

/** xoshiro128** step. The PRNG state is four uint32 words stored in GameState. */
export function nextRandom(state: RngState): { value: number; state: RngState } {
  const [s0, s1, s2, s3] = state;
  const value = (Math.imul(rotl(Math.imul(s1, 5), 7), 9) >>> 0) / 4294967296;
  const t = (s1 << 9) >>> 0;
  const n2 = (s2 ^ s0) >>> 0;
  const n3 = (s3 ^ s1) >>> 0;
  const n1 = (s1 ^ n2) >>> 0;
  const n0 = (s0 ^ n3) >>> 0;
  return { value, state: [n0, n1, (n2 ^ t) >>> 0, rotl(n3, 11)] };
}

/** Fisher-Yates shuffle. Returns a new array and the new RNG state. */
export function shuffle<T>(items: readonly T[], rngState: RngState): { items: T[]; state: RngState } {
  const out = items.slice();
  let state = rngState;
  for (let i = out.length - 1; i > 0; i--) {
    const r = nextRandom(state);
    state = r.state;
    const j = Math.floor(r.value * (i + 1));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return { items: out, state };
}

/** Shuffle using (and advancing) the rngState of a holder such as GameState. */
export function shuffleInState<T>(holder: { rngState: RngState }, items: readonly T[]): T[] {
  const r = shuffle(items, holder.rngState);
  holder.rngState = r.state;
  return r.items;
}
