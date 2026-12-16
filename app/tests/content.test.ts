import { buildDeck } from '../../engine/src/cards';
import { CONTENT_KEYS, cardContent, cardInfoFromId, cardTitle } from '../src/content/cardContent';
import { ar } from '../src/i18n/ar';
import { en } from '../src/i18n/en';
import { translate } from '../src/i18n';
import { describeEvent, extractReveals } from '../src/ui/eventText';
import { buildScoreRows, buildStandings } from '../src/ui/Scoreboard';
import { getPlayerView, createGame } from 'gog-engine';

describe('card content', () => {
  it('has a title for every contentKey of the engine deck and decodes every card id', () => {
    for (const card of buildDeck()) {
      expect(cardContent[card.contentKey]).toBeDefined();
      const info = cardInfoFromId(card.id);
      expect(info).toEqual({
        kind: card.kind,
        value: card.value,
        contentKey: card.contentKey,
        ...(card.command ? { command: card.command } : {}),
      });
    }
    expect(CONTENT_KEYS.length).toBe(new Set(buildDeck().map((c) => c.contentKey)).size);
  });

  it('uses the contentKey as the placeholder English title', () => {
    expect(cardTitle('judas', 'en')).toBe('judas');
    expect(cardTitle('judas', 'ar')).not.toBe('judas');
    expect(cardTitle('unknown_key', 'en')).toBe('unknown_key');
  });
});

describe('i18n', () => {
  it('has the same keys in ar and en and no empty strings', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    for (const v of Object.values(ar)) expect(v.length).toBeGreaterThan(0);
  });

  it('keeps the same placeholders in both languages', () => {
    const ph = (s: string): string[] => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect(ph(ar[key])).toEqual(ph(en[key]));
  });

  it('replaces parameters', () => {
    expect(translate('en', 'seat.bot', { n: 2 })).toBe('The Guide 2');
    expect(translate('ar', 'action.callReady')).toBe('جاهز أقابله');
  });
});

describe('event text and scoreboard data', () => {
  const t = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate('en', k, p);

  it('describes public events and extracts private reveals', () => {
    expect(describeEvent({ type: 'DRAW_PERFORMED', visibleTo: 'all', data: { player: 1 } }, t, 'en')).toBe('The Guide 1 drew a card.');
    expect(describeEvent({ type: 'SOMETHING_ELSE', visibleTo: 'all', data: {} }, t, 'en')).toBeNull();
    const reveals = extractReveals([
      { type: 'COMMAND_PEEK', visibleTo: [0], data: { targetPlayer: 2, slot: 1, cardId: 'n3_1' } },
      { type: 'COMMAND_SEE_OWN', visibleTo: [0], data: { slot: 0, cardId: 'n5_1' } },
      { type: 'COMMAND_TAKE_A_ROUND', visibleTo: [0], data: { cards: [{ player: 1, slot: 0, cardId: 'n1_1' }] } },
    ]);
    expect(reveals).toEqual([
      { player: 2, slot: 1, cardId: 'n3_1' },
      { player: 0, slot: 0, cardId: 'n5_1' },
      { player: 1, slot: 0, cardId: 'n1_1' },
    ]);
  });

  it('builds score rows and standings', () => {
    const view = getPlayerView(createGame({ playerCount: 2, seed: 1 }), 0);
    const data = buildScoreRows(view, t);
    expect(data.header).toEqual(['You', 'The Guide 1']);
    expect(data.rows[data.rows.length - 1]!.label).toBe('Total');
    expect(buildStandings(view, t)).toHaveLength(2);
  });
});
