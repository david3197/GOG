import fs from 'fs';
import path from 'path';
import { cardVerse } from '../src/content/cardTexts';

const JSON_PATH = path.resolve(__dirname, '../../content/cards.json');
const raw = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8')) as {
  contentKey: string;
  story: { title: string; body: string } | null;
  info: { heading: string; bullets: string[] } | null;
}[];

/** The cards whose own text pairs a quoted scripture line with a citation. The rest say so plainly. */
const WITH_VERSE = [
  'cana',
  'demas',
  'feeding_5000',
  'fruit_of_spirit',
  'jesus',
  'john_baptist',
  'lazarus',
  'matthew',
  'resurrection_appearances',
  'sacraments',
  'ten_virgins',
  'theophany',
  'widow_mites',
].sort();

describe('card verse', () => {
  it('gives a verse to exactly the cards whose text has one', () => {
    const withVerse = raw.filter((c) => cardVerse(c.contentKey) !== null).map((c) => c.contentKey).sort();
    expect(withVerse).toEqual(WITH_VERSE);
  });

  it('quotes only text that is really in the card, and always with a citation', () => {
    for (const c of raw) {
      const verse = cardVerse(c.contentKey);
      if (!verse) continue;
      const m = /^(.*)\s\(([1-3]?\s?[A-Z][A-Za-z]+(?:\s[A-Za-z]+){0,3}\s?\d+:\d+(?:[-–]\d+)?)\)$/.exec(verse);
      expect(m).not.toBeNull();
      const quote = m![1]!.replace(/^[*“"”\s]+|[*“"”\s]+$/g, '');
      const sources = [...(c.info?.bullets ?? []), c.story?.body ?? ''].join('\n');
      expect(sources).toContain(quote);
    }
  });

  it('never returns a bare key or an empty string', () => {
    for (const c of raw) {
      const verse = cardVerse(c.contentKey);
      if (verse === null) continue;
      expect(verse.length).toBeGreaterThan(12);
      expect(verse).not.toBe(c.contentKey);
    }
  });

  it('returns null for an unknown key', () => {
    expect(cardVerse('nope')).toBeNull();
  });
});
