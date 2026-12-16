import { act, renderHook } from '@testing-library/react-native';
import type { GameEvent } from 'gog-engine';
import { REVEAL_MS } from '../src/theme';
import { useReveals } from '../src/ui/useReveals';

const seeOwn = (slot: number, cardId = 'n3_0'): GameEvent => ({
  type: 'COMMAND_SEE_OWN',
  visibleTo: [0],
  data: { slot, cardId },
});
const other = (): GameEvent => ({ type: 'DRAW_PERFORMED', visibleTo: 'all', data: { player: 1 } });

describe('useReveals', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('expires every reveal exactly REVEAL_MS after it was added, whatever events come later', async () => {
    expect(REVEAL_MS).toBe(3000);
    const { result, rerender } = await renderHook(({ events }: { events: GameEvent[] }) => useReveals(events), {
      initialProps: { events: [] as GameEvent[] },
    });
    expect(result.current).toHaveLength(0);

    // reveal A at t = 0
    await rerender({ events: [seeOwn(0)] });
    expect(result.current.map((r: { slot: number }) => r.slot)).toEqual([0]);

    // another (non-reveal) event at t = 1000: this used to cancel the first timer
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await rerender({ events: [seeOwn(0), other()] });
    expect(result.current.map((r: { slot: number }) => r.slot)).toEqual([0]);

    // reveal B at t = 1000
    await rerender({ events: [seeOwn(0), other(), seeOwn(1)] });
    expect(result.current.map((r: { slot: number }) => r.slot)).toEqual([0, 1]);

    await act(async () => {
      jest.advanceTimersByTime(1999);
    });
    expect(result.current.map((r: { slot: number }) => r.slot)).toEqual([0, 1]); // t = 2999
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.map((r: { slot: number }) => r.slot)).toEqual([1]); // t = 3000: A is gone

    await act(async () => {
      jest.advanceTimersByTime(999);
    });
    expect(result.current.map((r: { slot: number }) => r.slot)).toEqual([1]); // t = 3999
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current).toHaveLength(0); // t = 4000: B is gone
  });

  it('clears the pending reveal timer on unmount only', async () => {
    const { rerender, unmount } = await renderHook(({ events }: { events: GameEvent[] }) => useReveals(events), {
      initialProps: { events: [] as GameEvent[] },
    });
    await rerender({ events: [seeOwn(2)] });
    const spy = jest.spyOn(global, 'clearTimeout');
    spy.mockClear();
    await unmount();
    expect(spy).toHaveBeenCalled(); // the pending reveal timer is cleared
    spy.mockRestore();
  });
});
