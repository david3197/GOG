import fs from 'fs';
import path from 'path';
import { buildDeck } from '../../engine/src/cards';
import { CONTENT_KEYS } from '../src/content/cardContent';
import { TEXT_KEYS, displayText, getCardTexts } from '../src/content/cardTexts';

const JSON_PATH = path.resolve(__dirname, '../../content/cards.json');
const raw = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8')) as {
  contentKey: string;
  printedTitle: string;
  printedText: string;
  printedCommandName: string | null;
  info: { heading: string; bullets: string[] } | null;
}[];

describe('card texts (single source: gog/content/cards.json)', () => {
  it('covers exactly the deck contentKeys and the app titles', () => {
    const deckKeys = [...new Set(buildDeck().map((c) => c.contentKey))].sort();
    expect([...TEXT_KEYS].sort()).toEqual(deckKeys);
    expect([...CONTENT_KEYS].sort()).toEqual(deckKeys);
  });

  it('returns the file content unchanged for every card', () => {
    for (const c of raw) {
      const texts = getCardTexts(c.contentKey);
      expect(texts).toEqual({
        printedTitle: c.printedTitle,
        printedText: c.printedText,
        printedCommandName: c.printedCommandName,
        info: c.info,
      });
    }
  });

  it('has no info for the Scribes and Pharisees card only', () => {
    for (const c of raw) expect(getCardTexts(c.contentKey)?.info === null).toBe(c.contentKey === 'scribes_pharisees');
  });

  it('displayText returns the string unchanged (asterisks, typos and all)', () => {
    for (const s of ['*quoted* text', 'Saint Mathew the evangelist', '', ' padded ']) expect(displayText(s)).toBe(s);
    for (const c of raw) {
      for (const b of c.info?.bullets ?? []) expect(displayText(b)).toBe(b);
    }
  });

  it('returns null for an unknown key', () => {
    expect(getCardTexts('nope')).toBeNull();
  });
});
