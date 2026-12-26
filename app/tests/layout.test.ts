import { MIN_CARD_W, CARD_RATIO, MAX_TESTED_HAND, MIN_FAN_VISIBLE, NOMINAL_HAND, computeLayout, handSlotRects, layoutBlocks, rectInside, rectsOverlap } from '../src/layout';
import type { Layout } from '../src/layout';

const SIZES: { w: number; h: number; name: string }[] = [
  { w: 360, h: 800, name: '360x800' },
  { w: 412, h: 915, name: '412x915' },
  { w: 800, h: 360, name: '800x360' },
  { w: 915, h: 412, name: '915x412' },
  { w: 768, h: 1024, name: '768x1024' },
  { w: 1024, h: 768, name: '1024x768' },
];

function safeFor(w: number, h: number) {
  return w > h
    ? { top: 0, right: 44, bottom: 21, left: 44 }
    : { top: 44, right: 0, bottom: 34, left: 0 };
}

describe.each(SIZES)('computeLayout $name', ({ w, h }) => {
  describe.each([2, 3, 4])('%i players', (playerCount) => {
    const layout: Layout = computeLayout({ width: w, height: h, playerCount, safeArea: safeFor(w, h) });

    it('uses the right orientation and sheet placement', () => {
      expect(layout.orientation).toBe(w > h ? 'landscape' : 'portrait');
      expect(layout.sheet.placement).toBe(w > h ? 'side' : 'bottom');
    });

    it('keeps every block inside the safe area', () => {
      for (const b of layoutBlocks(layout)) expect([b.name, rectInside(b.rect, layout.safe)]).toEqual([b.name, true]);
      expect(rectInside(layout.table, layout.safe)).toBe(true);
      expect(rectInside(layout.sheet.rect, layout.safe)).toBe(true);
    });

    it('has no overlapping blocks', () => {
      const blocks = layoutBlocks(layout);
      for (let i = 0; i < blocks.length; i++) {
        for (let j = i + 1; j < blocks.length; j++) {
          expect([blocks[i]!.name, blocks[j]!.name, rectsOverlap(blocks[i]!.rect, blocks[j]!.rect)]).toEqual([
            blocks[i]!.name,
            blocks[j]!.name,
            false,
          ]);
        }
      }
    });

    it('has big enough cards with a ratio of about 1.4', () => {
      expect(layout.card.w).toBeGreaterThanOrEqual(MIN_CARD_W);
      expect(Math.abs(layout.card.h / layout.card.w - CARD_RATIO)).toBeLessThan(0.05);
      for (const seat of layout.seats) {
        expect(seat.cardW).toBeGreaterThanOrEqual(MIN_CARD_W);
        expect(Math.abs(seat.cardH / seat.cardW - CARD_RATIO)).toBeLessThan(0.05);
      }
    });

    it('seats the human at the bottom and spreads the opponents', () => {
      expect(layout.seats).toHaveLength(playerCount);
      expect(layout.seats[0]!.side).toBe('bottom');
      const sides = layout.seats.slice(1).map((s) => s.side).sort();
      if (playerCount === 2) expect(sides).toEqual(['top']);
      if (playerCount === 3) expect(sides).toEqual(['left', 'right']);
      if (playerCount === 4) expect(sides).toEqual(['left', 'right', 'top']);
    });

    it('places hand slots inside the cards area, also for fanned hands', () => {
      for (const seat of layout.seats) {
        for (const count of [1, 4, MAX_TESTED_HAND]) {
          for (const s of handSlotRects(seat, count)) expect(rectInside(s.rect, seat.cardsArea)).toBe(true);
        }
        // A fanned hand may overlap. At a normal hand every card keeps enough of itself visible to
        // read; a bigger hand overlaps more, which is why the card search gives up width instead.
        const stepOf = (slots: ReturnType<typeof handSlotRects>): number =>
          seat.flow === 'horizontal' ? slots[1]!.rect.x - slots[0]!.rect.x : slots[1]!.rect.y - slots[0]!.rect.y;
        const nominal = handSlotRects(seat, NOMINAL_HAND);
        expect(stepOf(nominal)).toBeGreaterThanOrEqual(MIN_FAN_VISIBLE * seat.cardW - 0.001);
        const biggest = handSlotRects(seat, MAX_TESTED_HAND);
        expect(stepOf(biggest)).toBeGreaterThan(0);
      }
    });
  });
});

describe('layout details', () => {
  it('puts the human hand below the table centre and the piles inside the table', () => {
    const l = computeLayout({ width: 360, height: 800, playerCount: 3, safeArea: safeFor(360, 800) });
    expect(l.seats[0]!.area.y).toBeGreaterThan(l.drawPile.y);
    expect(rectInside(l.drawPile, l.table)).toBe(true);
    expect(rectInside(l.discardPile, l.table)).toBe(true);
  });

  it('is deterministic', () => {
    const a = computeLayout({ width: 915, height: 412, playerCount: 4, safeArea: safeFor(915, 412) });
    const b = computeLayout({ width: 915, height: 412, playerCount: 4, safeArea: safeFor(915, 412) });
    expect(a).toEqual(b);
  });
});
