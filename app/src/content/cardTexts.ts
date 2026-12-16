/**
 * Printed card texts. The single source of truth is gog/content/cards.json: it is imported here (Metro, Jest and
 * tsc all resolve it through the relative path), so there is no copy that can drift.
 */
import cardsJson from '../../../content/cards.json';

export interface CardInfo {
  heading: string;
  bullets: string[];
}

export interface CardTexts {
  printedTitle: string;
  printedText: string;
  printedCommandName: string | null;
  info: CardInfo | null;
}

interface RawCard {
  contentKey: string;
  story: { title: string; body: string } | null;
  printedTitle: string;
  printedText: string;
  printedCommandName: string | null;
  info: CardInfo | null;
}

const RAW = cardsJson as unknown as RawCard[];

/** The character story of each design, kept apart so the printed-text shape stays exactly as the file. */
const STORY_BY_KEY: Record<string, { title: string; body: string } | null> = Object.fromEntries(
  RAW.map((c) => [c.contentKey, c.story ?? null]),
);

const BY_KEY: Record<string, CardTexts> = Object.fromEntries(
  RAW.map((c) => [
    c.contentKey,
    {
      printedTitle: c.printedTitle,
      printedText: c.printedText,
      printedCommandName: c.printedCommandName ?? null,
      info: c.info ?? null,
    } satisfies CardTexts,
  ]),
);

/** Every contentKey that has printed texts (the 23 characters). */
export const TEXT_KEYS: readonly string[] = RAW.map((c) => c.contentKey);

export function getCardTexts(contentKey: string): CardTexts | null {
  return BY_KEY[contentKey] ?? null;
}

/**
 * Hook for later approved text cleanups. For now it returns the string unchanged: no stripping of asterisks and
 * no typo fixes.
 */
export function displayText(s: string): string {
  return s;
}

/** The raw record of each design, so a card's verse can come from its info bullets or its story. */
const RAW_BY_KEY: Record<string, RawCard> = Object.fromEntries(RAW.map((c) => [c.contentKey, c]));

/**
 * A quoted scripture line together with its printed citation, in the shapes the cards use:
 *   “Follow me, and I will make you fishers of men.” (Matthew 4:19)
 *   *“Repent, for the kingdom of heaven is at hand!”* (Matthew 3:2)
 *   “For the Son of Man came to seek and to save the lost.” — Luke 19:10
 */
const VERSE = /[\u201c"*]\s*([^\u201c\u201d"]{12,220}?)\s*[\u201d"*]\s*[*\s]*(?:\u2014|\u2013|-)?\s*\(?\s*([1-3]?\s?[A-Z][A-Za-z]+(?:\s[A-Za-z]+){0,3}\s?\d+:\d+(?:[-\u2013]\d+)?)\s*\)?/;

/**
 * One verse for a card: the first quoted scripture line that the card's own text (its info bullets,
 * then its story) pairs with a citation. Returns null when the card's text carries no such line, so
 * the caller can say so plainly instead of inventing a verse.
 */
export function cardVerse(contentKey: string): string | null {
  const card = RAW_BY_KEY[contentKey];
  if (!card) return null;
  const sources: string[] = [...(card.info?.bullets ?? []), card.story?.body ?? ''];
  for (const text of sources) {
    const m = VERSE.exec(text);
    if (!m) continue;
    const quote = (m[1] ?? '').trim();
    const ref = (m[2] ?? '').trim();
    if (quote && ref) return `${quote} (${ref})`;
  }
  return null;
}
