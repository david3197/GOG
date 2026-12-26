import { createGame, getPlayerView } from 'gog-engine';
import { revealedFor } from '../src/ui/revealedCards';

describe('hands are face down; looks are temporary', () => {
  it('a new game gives the human no face-up slot, only INITIAL_PEEK reveals', () => {
    const view = getPlayerView(createGame({ playerCount: 3, seed: 5 }), 0);
    expect(view.hands.flat().every((s) => s.hidden)).toBe(true);
    expect(view.reveals.map((r) => r.source)).toEqual(['INITIAL_PEEK', 'INITIAL_PEEK']);
  });

  it('a slot with no active reveal has no card to show (the seat renders the back)', () => {
    expect(revealedFor([], 0).size).toBe(0);
  });

  it('a slot with an active reveal gets its card (the seat renders the face); other seats and the start peek do not', () => {
    const reveals = [
      { id: 'a', player: 0, slot: 2, cardId: 'n5_1', expiresAt: 1 },
      { id: 'b', player: 1, slot: 0, cardId: 'n6_1', expiresAt: 1 },
      { id: 'c', player: 0, slot: 0, cardId: 'n7_1', expiresAt: 1, src: 'initial' as const },
    ] as unknown as Parameters<typeof revealedFor>[0];
    const mine = revealedFor(reveals, 0);
    expect([...mine.keys()]).toEqual([2]);
    expect(mine.get(2)?.id).toBe('n5_1');
  });
});
