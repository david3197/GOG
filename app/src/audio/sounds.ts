/**
 * The sound set: one sound per game event. Pure data and rules (no audio library), so tests can check
 * the files exist and that muting is respected without playing anything.
 */
export type SoundName =
  | 'draw' // a card leaves the deck
  | 'place' // a card lands on a pile or in a hand
  | 'flip' // a card turns over
  | 'take' // the discard card is taken
  | 'exchange' // cards trade places or one is handed over
  | 'command' // a command card resolves
  | 'success' // a match worked
  | 'error' // a match failed
  | 'call' // someone calls GOG
  | 'round' // a round ends
  | 'win' // you win the game
  | 'lose'; // you lose the game

/** File name of each sound under app/assets/sfx. */
export const SOUND_FILES: Record<SoundName, string> = {
  draw: 'draw.wav',
  place: 'place.wav',
  flip: 'flip.wav',
  take: 'take.wav',
  exchange: 'exchange.wav',
  command: 'command.wav',
  success: 'success.wav',
  error: 'error.wav',
  call: 'call.wav',
  round: 'round.wav',
  win: 'win.wav',
  lose: 'lose.wav',
};

export const SOUND_NAMES = Object.keys(SOUND_FILES) as SoundName[];

export interface SoundSettings {
  soundOn: boolean;
  /** 0 to 1. */
  volume: number;
}

export const DEFAULT_SOUND: SoundSettings = { soundOn: true, volume: 0.8 };

export function clampVolume(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_SOUND.volume;
}

/** The gain a play() must use, or null when nothing should play (sound off, or volume at zero). */
export function playGain(s: SoundSettings): number | null {
  if (!s.soundOn) return null;
  const v = clampVolume(s.volume);
  return v > 0 ? v : null;
}
