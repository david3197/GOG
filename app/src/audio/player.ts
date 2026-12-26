import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useSettings } from '../store/settings';
import { playGain, SOUND_NAMES, type SoundName } from './sounds';

const SOURCES: Record<SoundName, number> = {
  draw: require('../../assets/sfx/draw.wav'),
  place: require('../../assets/sfx/place.wav'),
  flip: require('../../assets/sfx/flip.wav'),
  take: require('../../assets/sfx/take.wav'),
  exchange: require('../../assets/sfx/exchange.wav'),
  command: require('../../assets/sfx/command.wav'),
  success: require('../../assets/sfx/success.wav'),
  error: require('../../assets/sfx/error.wav'),
  call: require('../../assets/sfx/call.wav'),
  round: require('../../assets/sfx/round.wav'),
  win: require('../../assets/sfx/win.wav'),
  lose: require('../../assets/sfx/lose.wav'),
};

/** Players per sound, so a sound can overlap itself (several cards landing together) without cutting off. */
const VOICES = 3;
const pool: Partial<Record<SoundName, { players: AudioPlayer[]; next: number }>> = {};

function voices(name: SoundName): { players: AudioPlayer[]; next: number } {
  return (pool[name] ??= { players: Array.from({ length: VOICES }, () => createAudioPlayer(SOURCES[name])), next: 0 });
}

/** Loads every sound once, so the first play is not late. Safe to call again. */
export function preloadSounds(): void {
  try {
    for (const name of SOUND_NAMES) voices(name);
  } catch {
    // Sound never blocks the game.
  }
}

/** Plays a sound now, unless sound is off. Respects the volume in the settings. */
export function play(name: SoundName): void {
  const { soundOn, volume } = useSettings.getState();
  const gain = playGain({ soundOn, volume });
  if (gain === null) return;
  try {
    const v = voices(name);
    const player = v.players[v.next]!;
    v.next = (v.next + 1) % VOICES;
    player.volume = gain;
    void player.seekTo(0);
    player.play();
  } catch {
    // Sound never blocks the game.
  }
}
