import { create } from 'zustand';

/**
 * Slots that are empty for a moment: while a card flies to or from a place in a hand, that place shows nothing
 * (not the old card, not the new one) until the cards have landed.
 */
interface SlotHoldState {
  hidden: Record<string, true>;
  hold(player: number, slot: number, ms: number): void;
}

const timers: Record<string, ReturnType<typeof setTimeout>> = {};
export const slotKey = (player: number, slot: number): string => `${player}:${slot}`;

export const useSlotHold = create<SlotHoldState>((set) => ({
  hidden: {},
  hold(player, slot, ms) {
    const key = slotKey(player, slot);
    clearTimeout(timers[key]);
    set((s) => ({ hidden: { ...s.hidden, [key]: true } }));
    timers[key] = setTimeout(() => {
      set((s) => {
        const { [key]: _gone, ...rest } = s.hidden;
        return { hidden: rest };
      });
    }, ms);
  },
}));
