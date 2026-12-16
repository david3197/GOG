/**
 * Placeholder card content. Later phases replace the titles (and add descriptions, art, ornaments) here
 * without touching logic. For now the English title is the contentKey itself.
 */
export interface CardTitle {
  en: string;
  ar: string;
}

export interface CardContent {
  title: CardTitle;
}

const AR: Record<string, string> = {
  jesus: 'يسوع',
  mary: 'مريم',
  john_baptist: 'يوحنا المعمدان',
  widow_mites: 'الأرملة وفلسيها',
  theophany: 'الظهور الإلهي',
  lazarus: 'لعازر',
  feeding_5000: 'إشباع الخمسة آلاف',
  cana: 'عرس قانا',
  sacraments: 'الأسرار',
  resurrection_appearances: 'ظهورات القيامة',
  fruit_of_spirit: 'ثمر الروح',
  ten_virgins: 'العشر عذارى',
  judas: 'يهوذا',
  peter: 'بطرس',
  thomas: 'توما',
  zacchaeus: 'زكا',
  mary_magdalene: 'مريم المجدلية',
  mark: 'مرقس',
  scribes_pharisees: 'الكتبة والفريسيون',
  matthew: 'متى',
  adam_eve: 'آدم وحواء',
  paul: 'بولس',
  demas: 'ديماس',
};

export const CONTENT_KEYS: readonly string[] = Object.keys(AR);

export const cardContent: Record<string, CardContent> = Object.fromEntries(
  Object.entries(AR).map(([key, ar]) => [key, { title: { en: key, ar } }]),
);

export function cardTitle(contentKey: string, lang: 'en' | 'ar'): string {
  const content = cardContent[contentKey];
  if (!content) return contentKey;
  return content.title[lang];
}

/** Content key of a number card value (a fixed table of the deck; the tests compare it with the engine deck). */
const NUMBER_KEYS: Record<number, string> = {
  [-1]: 'jesus',
  0: 'mary',
  1: 'john_baptist',
  2: 'widow_mites',
  3: 'theophany',
  4: 'lazarus',
  5: 'feeding_5000',
  6: 'cana',
  7: 'sacraments',
  8: 'resurrection_appearances',
  9: 'fruit_of_spirit',
  10: 'ten_virgins',
  30: 'judas',
};

const COMMAND_KEYS: Record<string, string> = {
  SEE_OWN: 'peter',
  PEEK_OTHER: 'thomas',
  EXCHANGE: 'zacchaeus',
  WIPEOUT: 'mary_magdalene',
  TAKE_A_ROUND: 'mark',
  MESS_UP: 'scribes_pharisees',
  GIVE_ONLY: 'matthew',
  ITS_UP_TO_YOU: 'adam_eve',
  SWAP_AND_SEE: 'paul',
  THIEF: 'demas',
};

export interface CardIdInfo {
  kind: 'number' | 'command';
  value: number;
  command?: string;
  contentKey: string;
}

/**
 * Event payloads carry card ids. The id format is part of the engine's documented rules ("n<value>_<copy>"
 * and "c_<COMMAND>_<copy>"), so the log can name a card without calling the engine.
 */
export function cardInfoFromId(cardId: string): CardIdInfo | null {
  const num = /^n(-?\d+)_\d+$/.exec(cardId);
  if (num) {
    const value = Number(num[1]);
    const contentKey = NUMBER_KEYS[value];
    return contentKey ? { kind: 'number', value, contentKey } : null;
  }
  const cmd = /^c_([A-Z_]+)_\d+$/.exec(cardId);
  if (cmd) {
    const command = cmd[1] as string;
    const contentKey = COMMAND_KEYS[command];
    return contentKey ? { kind: 'command', value: 10, command, contentKey } : null;
  }
  return null;
}
