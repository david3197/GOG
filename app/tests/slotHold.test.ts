import { slotKey, useSlotHold } from '../src/ui/slotHold';

describe('slots stay empty while cards fly', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('a held slot is empty until the time is up, and other slots are untouched', () => {
    useSlotHold.getState().hold(1, 2, 1000);
    expect(useSlotHold.getState().hidden[slotKey(1, 2)]).toBe(true);
    expect(useSlotHold.getState().hidden[slotKey(1, 3)]).toBeUndefined();
    jest.advanceTimersByTime(999);
    expect(useSlotHold.getState().hidden[slotKey(1, 2)]).toBe(true);
    jest.advanceTimersByTime(2);
    expect(useSlotHold.getState().hidden[slotKey(1, 2)]).toBeUndefined();
  });
  it('both places of an exchange are empty together and come back together', () => {
    useSlotHold.getState().hold(0, 1, 1000);
    useSlotHold.getState().hold(3, 0, 1000);
    expect(Object.keys(useSlotHold.getState().hidden).sort()).toEqual([slotKey(0, 1), slotKey(3, 0)].sort());
    jest.advanceTimersByTime(1001);
    expect(useSlotHold.getState().hidden).toEqual({});
  });
  it('holding again extends the time instead of cutting it short', () => {
    useSlotHold.getState().hold(2, 2, 500);
    jest.advanceTimersByTime(400);
    useSlotHold.getState().hold(2, 2, 500);
    jest.advanceTimersByTime(400);
    expect(useSlotHold.getState().hidden[slotKey(2, 2)]).toBe(true);
    jest.advanceTimersByTime(200);
    expect(useSlotHold.getState().hidden[slotKey(2, 2)]).toBeUndefined();
  });
});
