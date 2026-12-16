import { ar } from './ar';
import { en } from './en';
import type { Dictionary, TranslationKey } from './en';

export type Language = 'ar' | 'en';
export type { TranslationKey };

export const DEFAULT_LANGUAGE: Language = 'ar';

const dictionaries: Record<Language, Dictionary> = { ar, en };

export type TParams = Record<string, string | number>;

/** Translates a key, replacing {name} placeholders. Falls back to English, then to the key itself. */
export function translate(lang: Language, key: TranslationKey, params?: TParams): string {
  const template = dictionaries[lang][key] ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** Digits in the app's language: Arabic-Indic in Arabic ("٩ من ٢٣"), Latin in English ("9 of 23"). */
export function formatNumber(n: number, lang: Language): string {
  const text = String(n);
  return lang === 'ar' ? text.replace(/\d/g, (d) => AR_DIGITS[Number(d)]!) : text;
}

let currentLanguage: Language = DEFAULT_LANGUAGE;

export function setLanguage(lang: Language): void {
  currentLanguage = lang;
}

export function getLanguage(): Language {
  return currentLanguage;
}

/** t() uses the current language. Components call useT() (src/store) so they re-render on a language change. */
export function t(key: TranslationKey, params?: TParams): string {
  return translate(currentLanguage, key, params);
}
