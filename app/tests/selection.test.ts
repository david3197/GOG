import { applyAction, createGame, getLegalActions } from 'gog-engine';
import type { Action, GameState } from 'gog-engine';
import {
  completeTakeARound,
  copyToken,
  drawnDecisionOptions,
  instructionFor,
  playerToken,
  pushToken,
  resolveSelection,
  slotToken,
  tokenForPress,
  turnStartOptions,
} from '../src/selection';
import type { Token } from '../src/selection';
import { applies, commandState, legalOf } from './helpers';

/** Taps the first offered option until one action is left. Returns the action and the taps. */
function autoSelect(legal: Action[]): { action: Action; taps: Token[] } {
  let chosen: Token[] = [];
  for (let guard = 0; guard < 20; guard++) {
    const step = resolveSelection(legal, chosen);
    if (step.kind === 'done') return { action: step.action, taps: chosen };
    if (step.kind === 'none') throw new Error('no candidates');
    chosen = [...chosen, step.options[0]!];
  }
  throw new Error('selection did not finish');
}

describe('progressive filtering for every command', () => {
  const ALL = [
    'SEE_OWN',
    'PEEK_OTHER',
    'EXCHANGE',
    'WIPEOUT',
    'TAKE_A_ROUND',
    'MESS_UP',
    'GIVE_ONLY',
    'SWAP_AND_SEE',
  ] as const;

  it.each(ALL)('%s: always-first selection ends with a legal, applicable action', (command) => {
    for (const playerCount of [2, 3, 4] as const) {
      const state = commandState(command, { playerCount });
      const legal = legalOf(state);
      const sel = legal.filter((a) => a.type === 'RESOLVE_COMMAND');
      expect(sel.length).toBeGreaterThan(0);
      const { action } = autoSelect(sel);
      expect(sel).toContainEqual(action);
      expect(applies(state, action)).toBe(true);
    }
  });

  it('SEE_OWN: two taps on two own cards, in any order', () => {
    const legal = legalOf(commandState('SEE_OWN'));
    const one = resolveSelection(legal, [slotToken(0, 3)]);
    expect(one.kind).toBe('choose');
    const step = resolveSelection(legal, [slotToken(0, 3), slotToken(0, 1)]);
    expect(step).toEqual({ kind: 'done', action: { type: 'RESOLVE_COMMAND', params: { command: 'SEE_OWN', slot: 1, slot2: 3 } } });
    expect(resolveSelection(legal, [slotToken(0, 1), slotToken(0, 3)])).toEqual(step);
  });

  it('PEEK_OTHER: a tap on an opponent card, none on own cards', () => {
    const legal = legalOf(commandState('PEEK_OTHER'));
    const first = resolveSelection(legal, []);
    expect(first.kind).toBe('choose');
    if (first.kind === 'choose') expect(first.options.every((o) => o.player !== 0)).toBe(true);
    expect(resolveSelection(legal, [slotToken(2, 1)])).toEqual({
      kind: 'done',
      action: { type: 'RESOLVE_COMMAND', params: { command: 'PEEK_OTHER', targetPlayer: 2, slot: 1 } },
    });
  });

  it('EXCHANGE: own slot, then target slot, then exactly one action', () => {
    const legal = legalOf(commandState('EXCHANGE'));
    const afterOwn = resolveSelection(legal, [slotToken(0, 1)]);
    expect(afterOwn.kind).toBe('choose');
    if (afterOwn.kind === 'choose') {
      expect(afterOwn.candidates.length).toBeGreaterThan(1);
      expect(afterOwn.options.every((o) => o.kind === 'slot' && o.player !== 0)).toBe(true);
    }
    expect(resolveSelection(legal, [slotToken(0, 1), slotToken(1, 3)])).toEqual({
      kind: 'done',
      action: { type: 'RESOLVE_COMMAND', params: { command: 'EXCHANGE', ownSlot: 1, targetPlayer: 1, targetSlot: 3 } },
    });
  });

  it('WIPEOUT: one tap on an own slot', () => {
    const legal = legalOf(commandState('WIPEOUT'));
    expect(resolveSelection(legal, [slotToken(0, 0)]).kind).toBe('done');
  });

  it('TAKE_A_ROUND: one pick from every player, in any order', () => {
    const state = commandState('TAKE_A_ROUND', { playerCount: 3 });
    const legal = legalOf(state);
    const first = resolveSelection(legal, []);
    expect(first.kind).toBe('choose');
    if (first.kind === 'choose') expect(first.options.every((o) => o.kind === 'slot')).toBe(true);
    const taps = [slotToken(2, 0), slotToken(0, 1), slotToken(1, 2)];
    const step = resolveSelection(legal, taps);
    expect(step.kind).toBe('done');
    if (step.kind === 'done') expect(applies(state, step.action)).toBe(true);
    // a second card of the same player is refused
    expect(pushToken(legal, [slotToken(0, 1)], slotToken(0, 2))).toBeNull();
  });

  it('MESS_UP: a tap on a player', () => {
    const legal = legalOf(commandState('MESS_UP', { playerCount: 3 }));
    expect(resolveSelection(legal, [playerToken(2)])).toEqual({
      kind: 'done',
      action: { type: 'RESOLVE_COMMAND', params: { command: 'MESS_UP', targetPlayer: 2 } },
    });
    expect(pushToken(legal, [], playerToken(0))).toBeNull();
  });

  it('GIVE_ONLY: own slot, then the receiving player', () => {
    const legal = legalOf(commandState('GIVE_ONLY'));
    expect(resolveSelection(legal, [slotToken(0, 2), playerToken(1)])).toEqual({
      kind: 'done',
      action: { type: 'RESOLVE_COMMAND', params: { command: 'GIVE_ONLY', ownSlot: 2, targetPlayer: 1 } },
    });
  });

  it('SWAP_AND_SEE: the reveal needs no tap, then two own cards pick the reorder', () => {
    const legal = legalOf(commandState('SWAP_AND_SEE', { playerCount: 3 }));
    expect(resolveSelection(legal, [])).toEqual({
      kind: 'done',
      action: { type: 'RESOLVE_COMMAND', params: { command: 'SWAP_AND_SEE' } },
    });
    const decisionState = commandState('SWAP_AND_SEE', { playerCount: 3, step: 'SWAP_DECISION' });
    const decisionLegal = legalOf(decisionState).filter((a) => a.type === 'SWAP_AND_SEE_DECISION');
    const first = resolveSelection(decisionLegal, []);
    expect(first.kind).toBe('choose');
    if (first.kind === 'choose') expect(first.options.every((o) => o.kind === 'slot' && o.player === 0)).toBe(true);
    const swap = resolveSelection(decisionLegal, [slotToken(0, 3), slotToken(0, 1)]);
    expect(swap).toEqual({ kind: 'done', action: { type: 'SWAP_AND_SEE_DECISION', a: 1, b: 3 } });
    if (swap.kind === 'done') expect(applies(decisionState, swap.action)).toBe(true);
    // the same slot twice is not a pair
    expect(pushToken(decisionLegal, [slotToken(0, 1)], slotToken(0, 1))).toBeNull();
  });

  it("ITS_UP_TO_YOU: choose the command to copy, then that command's selection", () => {
    const state = commandState('ITS_UP_TO_YOU', { playerCount: 3, discard: ['c_EXCHANGE_1', 'c_MESS_UP_1', 'c_SEE_OWN_1'] });
    const legal = legalOf(state);
    const sel = legal.filter((a) => a.type === 'RESOLVE_COMMAND');
    const first = resolveSelection(sel, []);
    expect(first.kind === 'choose' && first.options.map((o) => o.key).sort()).toEqual([
      'copy:EXCHANGE',
      'copy:MESS_UP',
      'copy:SEE_OWN',
    ]);
    const exch = resolveSelection(sel, [copyToken('EXCHANGE'), slotToken(0, 0), slotToken(2, 1)]);
    expect(exch.kind).toBe('done');
    if (exch.kind === 'done') {
      expect(exch.action).toEqual({
        type: 'RESOLVE_COMMAND',
        params: { command: 'ITS_UP_TO_YOU', copyCommand: 'EXCHANGE', ownSlot: 0, targetPlayer: 2, targetSlot: 1 },
      });
      expect(applies(state, exch.action)).toBe(true);
    }
    expect(resolveSelection(sel, [copyToken('MESS_UP'), playerToken(1)]).kind).toBe('done');
    expect(resolveSelection(sel, [copyToken('SEE_OWN'), slotToken(0, 3), slotToken(0, 0)]).kind).toBe('done');
  });

  it('ITS_UP_TO_YOU can copy TAKE_A_ROUND with one pick per player', () => {
    const state = commandState('ITS_UP_TO_YOU', { playerCount: 2, discard: ['c_TAKE_A_ROUND_1'] });
    const sel = legalOf(state).filter((a) => a.type === 'RESOLVE_COMMAND');
    const step = resolveSelection(sel, [copyToken('TAKE_A_ROUND'), slotToken(0, 0), slotToken(1, 1)]);
    expect(step.kind).toBe('done');
    if (step.kind === 'done') expect(applies(state, step.action)).toBe(true);
  });

  it('illegal taps do nothing', () => {
    const legal = legalOf(commandState('EXCHANGE'));
    expect(pushToken(legal, [], slotToken(1, 0))).toBeNull(); // opponent slot first
    expect(pushToken(legal, [], playerToken(1))).toBeNull();
    expect(pushToken(legal, [slotToken(0, 0)], slotToken(0, 1))).toBeNull();
    expect(resolveSelection(legal, [slotToken(5, 5)]).kind).toBe('none');
  });
});

describe('TAKE_A_ROUND with 4 players', () => {
  it('offers every slot even though the engine list is capped', () => {
    const state = commandState('TAKE_A_ROUND', { playerCount: 4 });
    const engineLegal = legalOf(state).filter((a) => a.type === 'RESOLVE_COMMAND');
    const full = completeTakeARound(engineLegal, state.hands.map((h) => h.length));
    const taps = [slotToken(0, 3), slotToken(1, 3), slotToken(2, 3), slotToken(3, 3)];
    const capped = resolveSelection(engineLegal, taps);
    expect(capped.kind).toBe('none');
    const step = resolveSelection(full, taps);
    expect(step.kind).toBe('done');
    if (step.kind === 'done') expect(applies(state, step.action)).toBe(true);
  });

  it('leaves other actions untouched', () => {
    const state = commandState('SEE_OWN');
    const legal = legalOf(state);
    expect(completeTakeARound(legal, state.hands.map((h) => h.length))).toEqual(legal);
  });
});

describe('the other phases', () => {
  it('GUESS_THIEF is a single tap on a player', () => {
    const base = JSON.parse(JSON.stringify(createGame({ playerCount: 3, seed: 3, minTurnsBeforeCall: 0 }))) as GameState;
    base.phase = 'THIEF_GUESS';
    base.caller = 0;
    const legal = getLegalActions(base, 0);
    expect(resolveSelection(legal, [playerToken(2)])).toEqual({ kind: 'done', action: { type: 'GUESS_THIEF', suspect: 2 } });
    expect(pushToken(legal, [], playerToken(0))).toBeNull();
    // passing needs no tap: it is one of the candidates, so the screen offers it as a button
    const first = resolveSelection(legal, []);
    expect(first.kind).toBe('choose');
    if (first.kind === 'choose') {
      expect(first.candidates.some((a) => a.type === 'PASS_THIEF')).toBe(true);
      expect(first.options.every((o) => o.kind === 'player')).toBe(true);
    }
  });

  it('TURN_START: draw, call ready and slot menus come from the legal list', () => {
    const state = createGame({ playerCount: 2, seed: 11, minTurnsBeforeCall: 0 });
    const opts = turnStartOptions(getLegalActions(state, 0));
    expect(opts.canDraw).toBe(true);
    expect(opts.canCallReady).toBe(true);
    expect([...opts.slotMenus.keys()].sort()).toEqual([0, 1, 2, 3]);
    expect(opts.slotMenus.get(1)!.map((a) => a.type).sort()).toEqual(['MATCH', 'TAKE_DISCARD']);
  });

  it('DRAWN_DECISION: keep slots plus a discard button', () => {
    const state = createGame({ playerCount: 2, seed: 11, minTurnsBeforeCall: 0 });
    const drawn = applyAction(state, 0, { type: 'DRAW' });
    if (!drawn.ok) throw new Error(drawn.error);
    const opts = drawnDecisionOptions(getLegalActions(drawn.state, 0));
    expect(opts.canDiscard).toBe(true);
    expect([...opts.keepSlots]).toEqual([0, 1, 2, 3]);
    const keep = resolveSelection(getLegalActions(drawn.state, 0), [slotToken(0, 2)]);
    expect(keep).toEqual({ kind: 'done', action: { type: 'KEEP_DRAWN', slotIndex: 2 } });
  });

  it('tokenForPress prefers a slot token over a player token', () => {
    const options: Token[] = [slotToken(1, 2), playerToken(1)];
    expect(tokenForPress(options, 1, 2)).toEqual(slotToken(1, 2));
    expect(tokenForPress(options, 1, 3)).toEqual(playerToken(1));
    expect(tokenForPress(options, 2, 0)).toBeNull();
  });
});

describe('instructionFor', () => {
  it('follows the steps of each command', () => {
    expect(instructionFor('EXCHANGE', 'RESOLVE', [])).toBe('instr.EXCHANGE.own');
    expect(instructionFor('EXCHANGE', 'RESOLVE', [slotToken(0, 0)])).toBe('instr.EXCHANGE.target');
    expect(instructionFor('GIVE_ONLY', 'RESOLVE', [slotToken(0, 0)])).toBe('instr.GIVE_ONLY.target');
    expect(instructionFor('TAKE_A_ROUND', 'RESOLVE', [])).toBe('instr.TAKE_A_ROUND');
    expect(instructionFor('ITS_UP_TO_YOU', 'RESOLVE', [])).toBe('instr.ITS_UP_TO_YOU.copy');
    expect(instructionFor('ITS_UP_TO_YOU', 'RESOLVE', [copyToken('EXCHANGE')])).toBe('instr.EXCHANGE.own');
    expect(instructionFor('SWAP_AND_SEE', 'SWAP_DECISION', [])).toBe('instr.SWAP_AND_SEE.reorder');
    expect(instructionFor('SWAP_AND_SEE', 'SWAP_DECISION', [slotToken(0, 0)])).toBe('instr.SWAP_AND_SEE.reorder2');
  });
});
