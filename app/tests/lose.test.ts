import { shouldShowLoseMessage } from '../src/ui/loseMessage';
import { ar } from '../src/i18n/ar';
import { en } from '../src/i18n/en';

const over = (winners: number[]) => ({ phase: 'GAME_OVER' as const, winners });

describe('lose message condition', () => {
  it('lost and learned: shown', () => {
    expect(shouldShowLoseMessage(over([1]), 1)).toBe(true);
    expect(shouldShowLoseMessage(over([1, 2]), 3)).toBe(true);
  });
  it('lost and did not learn: hidden', () => {
    expect(shouldShowLoseMessage(over([2]), 0)).toBe(false);
  });
  it('won and learned: hidden (also when tied for the win)', () => {
    expect(shouldShowLoseMessage(over([0]), 2)).toBe(false);
    expect(shouldShowLoseMessage(over([0, 1]), 2)).toBe(false);
  });
  it('only at GAME_OVER', () => {
    expect(shouldShowLoseMessage({ phase: 'ROUND_OVER', winners: [] }, 2)).toBe(false);
  });
  it('has the exact texts in both dictionaries', () => {
    expect(en['lose.learned']).toBe(
      'You may lose in the world, but you took a step nearer to Jesus by knowing Him more through one card.',
    );
    expect(ar['lose.learned']).toBe('قد تخسر في العالم، لكنك اقتربت خطوة من يسوع بمعرفتك الأكثر عنه من خلال كارت واحد.');
  });
});
