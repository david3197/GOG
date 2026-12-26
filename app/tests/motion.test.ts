import { readFileSync } from 'fs';
import { join } from 'path';
import { MOVE_FAR_MS, MOVE_NEAR_MS, moveMs, rectDistance } from '../src/ui/motionConfig';

const src = (f: string): string => readFileSync(join(__dirname, '../src/ui', f), 'utf8');

describe('card movement', () => {
  it('moves take about 600 ms close by and up to 1000 ms across the table (slower than the 600 to 850 ms flights of the reference, by request)', () => {
    expect(moveMs(0)).toBe(MOVE_NEAR_MS);
    expect(moveMs(40)).toBeGreaterThanOrEqual(600);
    expect(moveMs(40)).toBeLessThanOrEqual(660);
    expect(moveMs(2000)).toBe(MOVE_FAR_MS);
    expect(MOVE_FAR_MS).toBeGreaterThanOrEqual(600);
    expect(MOVE_FAR_MS).toBeLessThanOrEqual(1100);
  });
  it('longer distance never takes less time', () => {
    let prev = 0;
    for (let d = 0; d <= 800; d += 50) {
      const ms = moveMs(d);
      expect(ms).toBeGreaterThanOrEqual(prev);
      prev = ms;
    }
  });
  it('distance is measured centre to centre', () => {
    expect(rectDistance({ x: 0, y: 0, w: 10, h: 10 }, { x: 30, y: 40, w: 10, h: 10 })).toBe(50);
  });
  it('no spring, linear travel, squash flip or drag tilt is left in the movement code', () => {
    for (const f of ['Motion.tsx', 'HandCard.tsx']) expect(src(f)).not.toMatch(/withSpring/);
    const fx = src('fx.tsx');
    expect(fx).not.toMatch(/Easing\.linear/);
    expect(fx).not.toMatch(/scaleX/);
    expect(fx).toMatch(/rotateY/);
    expect(src('HandCard.tsx')).not.toMatch(/dx\.value \/ 18/);
  });
});
