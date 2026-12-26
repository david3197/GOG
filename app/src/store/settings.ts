import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { BotLevel } from 'gog-engine';
import { DEFAULT_LANGUAGE, setLanguage, translate } from '../i18n';
import type { Language, TParams, TranslationKey } from '../i18n';
import { clampVolume, DEFAULT_SOUND } from '../audio/sounds';

export const STORAGE_KEYS = {
  language: 'gog.language',
  botLevel: 'gog.botLevel',
  soundOn: 'gog.soundOn',
  volume: 'gog.volume',
} as const;

export const DEFAULT_BOT_LEVEL: BotLevel = 'medium';

export function isLanguage(value: unknown): value is Language {
  return value === 'ar' || value === 'en';
}

export function isBotLevel(value: unknown): value is BotLevel {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

interface SettingsState {
  language: Language;
  botLevel: BotLevel;
  soundOn: boolean;
  volume: number;
  loaded: boolean;
  load(): Promise<void>;
  setLanguage(lang: Language): Promise<void>;
  setBotLevel(level: BotLevel): Promise<void>;
  setSoundOn(on: boolean): Promise<void>;
  setVolume(volume: number): Promise<void>;
}

export const useSettings = create<SettingsState>((set) => ({
  language: DEFAULT_LANGUAGE,
  botLevel: DEFAULT_BOT_LEVEL,
  soundOn: DEFAULT_SOUND.soundOn,
  volume: DEFAULT_SOUND.volume,
  loaded: false,
  async load() {
    try {
      const [lang, level, on, vol] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.language),
        AsyncStorage.getItem(STORAGE_KEYS.botLevel),
        AsyncStorage.getItem(STORAGE_KEYS.soundOn),
        AsyncStorage.getItem(STORAGE_KEYS.volume),
      ]);
      const language = isLanguage(lang) ? lang : DEFAULT_LANGUAGE;
      setLanguage(language);
      set({
        language,
        botLevel: isBotLevel(level) ? level : DEFAULT_BOT_LEVEL,
        soundOn: on === null ? DEFAULT_SOUND.soundOn : on === 'true',
        volume: vol === null ? DEFAULT_SOUND.volume : clampVolume(Number(vol)),
        loaded: true,
      });
    } catch {
      set({ loaded: true });
    }
  },
  async setLanguage(language) {
    setLanguage(language);
    set({ language });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.language, language);
    } catch {
      // Storage failures never block the game.
    }
  },
  async setSoundOn(soundOn) {
    set({ soundOn });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.soundOn, String(soundOn));
    } catch {
      // Storage failures never block the game.
    }
  },
  async setVolume(volume) {
    const v = clampVolume(volume);
    set({ volume: v });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.volume, String(v));
    } catch {
      // Storage failures never block the game.
    }
  },
  async setBotLevel(botLevel) {
    set({ botLevel });
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.botLevel, botLevel);
    } catch {
      // Storage failures never block the game.
    }
  },
}));

/** Returns a translate function bound to the current language; the component re-renders when it changes. */
export function useT(): (key: TranslationKey, params?: TParams) => string {
  const language = useSettings((s) => s.language);
  return (key, params) => translate(language, key, params);
}
