import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { TEXT_KEYS } from '../content/cardTexts';

export const PROFILE_STORAGE_KEY = 'gog.profile.unlocked';
export const TOTAL_CHARACTERS = TEXT_KEYS.length;

/** Keeps only known contentKeys, once each, in the order of the deck table. Anything else is garbage. */
export function sanitizeUnlocked(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set(value.filter((v): v is string => typeof v === 'string'));
  return TEXT_KEYS.filter((k) => seen.has(k));
}

interface ProfileState {
  unlocked: string[];
  loaded: boolean;
  load(): Promise<void>;
  /** Unlocks a character. Returns true only the first time. Unknown keys are ignored. */
  unlock(contentKey: string): Promise<boolean>;
}

export const useProfile = create<ProfileState>((set, get) => ({
  unlocked: [],
  loaded: false,
  async load() {
    try {
      const raw = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
      let parsed: unknown = [];
      if (raw) {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = [];
        }
      }
      // Keys unlocked before the load finished are kept.
      const merged = sanitizeUnlocked([...sanitizeUnlocked(parsed), ...get().unlocked]);
      set({ unlocked: merged, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
  async unlock(contentKey) {
    if (!TEXT_KEYS.includes(contentKey)) return false;
    if (get().unlocked.includes(contentKey)) return false;
    const unlocked = sanitizeUnlocked([...get().unlocked, contentKey]);
    set({ unlocked });
    try {
      await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(unlocked));
    } catch {
      // Storage failures never block the game.
    }
    return true;
  },
}));
