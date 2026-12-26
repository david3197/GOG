import type { GameEvent } from 'gog-engine';
import { extractReveals } from '../src/ui/eventText';
import { revealedFor } from '../src/ui/revealedCards';

const ev = (type: string, data: Record<string, unknown>, visibleTo: GameEvent['visibleTo'] = 'all'): GameEvent => ({ type, visibleTo, data }) as unknown as GameEvent;

describe('what everybody sees when somebody looks: an eye, never the card', () => {
  it('a look at another player marks that card with an eye and carries no card', () => {
    const r = extractReveals([ev('COMMAND_RESOLVED', { command: 'PEEK_OTHER', actor: 2, targetPlayer: 1, slot: 3 })]);
    expect(r).toEqual([{ player: 1, slot: 3, cardId: '', src: 'eye' }]);
  });
  it('seeing two own cards marks both; a bot looking at its own cards marks the bot cards', () => {
    const r = extractReveals([ev('COMMAND_RESOLVED', { command: 'SEE_OWN', actor: 3, slot: 0, slot2: 2 })]);
    expect(r.map((x) => [x.player, x.slot, x.src])).toEqual([[3, 0, 'eye'], [3, 2, 'eye']]);
  });
  it('take a round marks one card of each player', () => {
    const picks = [{ player: 0, slot: 1 }, { player: 1, slot: 0 }, { player: 2, slot: 3 }];
    const r = extractReveals([ev('COMMAND_RESOLVED', { command: 'TAKE_A_ROUND', actor: 1, picks })]);
    expect(r.map((x) => [x.player, x.slot])).toEqual([[0, 1], [1, 0], [2, 3]]);
    expect(r.every((x) => x.src === 'eye' && x.cardId === '')).toBe(true);
  });
  it('the actor still gets the card itself (two cards for see-own), but an eye never turns a card face up', () => {
    const priv = extractReveals([ev('COMMAND_SEE_OWN', { slot: 1, cardId: 'n5_1', slot2: 3, cardId2: 'n6_1' }, [0] as never)]);
    expect(priv.map((x) => [x.slot, x.cardId])).toEqual([[1, 'n5_1'], [3, 'n6_1']]);
    const timed = [
      ...priv.map((x, i) => ({ ...x, id: i })),
      { player: 1, slot: 0, cardId: '', src: 'eye' as const, id: 9 },
    ];
    expect([...revealedFor(timed as never, 0).keys()]).toEqual([1, 3]);
    expect(revealedFor(timed as never, 1).size).toBe(0);
  });
});
