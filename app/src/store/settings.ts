import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { BotLevel } from 'gog-engine';
import { DEFAULT_LANGUAGE, setLanguage, translate } from '../i18n';
import type { Language, TParams, TranslationKey } from '../i18n';

export const STORAGE_KEYS = {
  language: 'gog.language',
  botLevel: 'gog.botLevel',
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
  loaded: boolean;
  load(): Promise<void>;
  setLanguage(lang: Language): Promise<void>;
  setBotLevel(level: BotLevel): Promise<void>;
}

export const useSettings = create<SettingsState>((set) => ({
  language: DEFAULT_LANGUAGE,
  botLevel: DEFAULT_BOT_LEVEL,
  loaded: false,
  async load() {
    try {
      const [lang, level] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.language),
        AsyncStorage.getItem(STORAGE_KEYS.botLevel),
      ]);
      const language = isLanguage(lang) ? lang : DEFAULT_LANGUAGE;
      setLanguage(language);
      set({ language, botLevel: isBotLevel(level) ? level : DEFAULT_BOT_LEVEL, loaded: true });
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
