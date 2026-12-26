import { computeLayout, rectInside } from '../src/layout';

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

describe('the cards in the middle of the table are the biggest cards', () => {
  for (const n of [4, 5, 7]) for (const [w, h] of [[915, 412], [844, 390], [640, 360]] as [number, number][]) {
    it(`${n} players ${w}x${h}: discard 2x a hand card, pile and drawn card 1.7x, all inside the table`, () => {
      const l = computeLayout({ width: w, height: h, playerCount: n, safeArea: NONE });
      expect(l.discardPile.w / l.card.w).toBeCloseTo(2.0, 1);
      expect(l.drawPile.w / l.card.w).toBeCloseTo(1.7, 1);
      expect(l.drawnSpot.w).toBe(l.drawPile.w);
      expect(l.discardPile.w).toBeGreaterThan(l.drawPile.w);
      for (const r of [l.discardPile, l.drawPile, l.drawnSpot]) expect(rectInside(r, l.safe)).toBe(true);
    });
  }
});
