import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { DEFAULT_SOUND, playGain, SOUND_FILES, SOUND_NAMES } from '../src/audio/sounds';

const created: { play: jest.Mock; seekTo: jest.Mock; volume: number }[] = [];
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    const p = { play: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), volume: 0 };
    created.push(p);
    return p;
  },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));

const dir = join(__dirname, '../assets/sfx');

function wavInfo(file: string): { ms: number; peak: number } {
  const b = readFileSync(join(dir, file));
  const rate = b.readUInt32LE(24);
  const dataLen = b.readUInt32LE(40);
  let peak = 0;
  for (let i = 44; i < 44 + dataLen; i += 2) peak = Math.max(peak, Math.abs(b.readInt16LE(i)) / 32768);
  return { ms: (dataLen / 2 / rate) * 1000, peak };
}

describe('sound set', () => {
  it('has one file per event, and every file exists', () => {
    expect(SOUND_NAMES.length).toBeGreaterThanOrEqual(12);
    for (const name of SOUND_NAMES) expect(existsSync(join(dir, SOUND_FILES[name]))).toBe(true);
    expect(new Set(Object.values(SOUND_FILES)).size).toBe(SOUND_NAMES.length);
  });
  it('card sounds are short soft taps, the musical ones follow the reference, and nothing clips', () => {
    const MAX: Record<string, number> = { call: 700, round: 1100, win: 900, lose: 800 }; // the horn notes of the reference
    for (const name of SOUND_NAMES) {
      const { ms, peak } = wavInfo(SOUND_FILES[name]);
      expect(ms).toBeGreaterThanOrEqual(60);
      expect(ms).toBeLessThanOrEqual(MAX[name] ?? 350);
      expect(peak).toBeLessThan(0.95);
    }
  });
  it('none of the old placeholders is referenced', () => {
    const files = Object.values(SOUND_FILES);
    for (const old of ['throw.wav', 'match.wav', 'fail.wav']) expect(files).not.toContain(old);
  });
});

describe('mute and volume', () => {
  it('playGain is null when sound is off or the volume is zero', () => {
    expect(playGain({ soundOn: false, volume: 1 })).toBeNull();
    expect(playGain({ soundOn: true, volume: 0 })).toBeNull();
    expect(playGain(DEFAULT_SOUND)).toBe(DEFAULT_SOUND.volume);
    expect(playGain({ soundOn: true, volume: 3 })).toBe(1);
  });
  it('play() plays nothing when muted, and plays at the volume when on', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { play } = require('../src/audio/player');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useSettings } = require('../src/store/settings');
    const plays = () => created.reduce((n, p) => n + p.play.mock.calls.length, 0);
    useSettings.setState({ soundOn: false, volume: 0.6 });
    play('place');
    expect(plays()).toBe(0);
    useSettings.setState({ soundOn: true, volume: 0.6 });
    play('place');
    expect(plays()).toBe(1);
    expect(created.find((p) => p.play.mock.calls.length === 1)?.volume).toBe(0.6);
  });
  it('the same sound can overlap itself without cutting off', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { play } = require('../src/audio/player');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useSettings } = require('../src/store/settings');
    useSettings.setState({ soundOn: true, volume: 1 });
    const before = created.reduce((n, p) => n + p.play.mock.calls.length, 0);
    play('draw');
    play('draw');
    expect(created.reduce((n, p) => n + p.play.mock.calls.length, 0) - before).toBe(2);
    const used = created.filter((p) => p.play.mock.calls.length > 0 && p.volume === 1);
    expect(used.length).toBeGreaterThanOrEqual(2);
  });
});
