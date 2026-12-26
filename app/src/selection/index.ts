/**
 * Progressive filtering of the legal actions. The UI never re-implements the rules: every interaction is
 * "the user has chosen some tokens, keep the legal actions that agree with them, offer what can come next,
 * and when exactly one complete action is left, submit it".
 */
import type { Action, CommandParams, PlayerId } from 'gog-engine';

export type TokenKind = 'slot' | 'player' | 'mode' | 'copy';

export interface Token {
  /** Unique key: the same choice always has the same key. */
  key: string;
  kind: TokenKind;
  /** For "slot" and "player" tokens. */
  player?: PlayerId;
  /** For "slot" tokens. */
  slot?: number;
  /** For "mode" and "copy" tokens. */
  value?: string;
  /** For "mode" tokens: which choice this is (for example "takeARound" or "swap"). */
  group?: string;
}

export const slotToken = (player: PlayerId, slot: number): Token => ({
  key: `slot:${player}:${slot}`,
  kind: 'slot',
  player,
  slot,
});
export const playerToken = (player: PlayerId): Token => ({ key: `player:${player}`, kind: 'player', player });
export const modeToken = (group: string, value: string): Token => ({
  key: `mode:${group}:${value}`,
  kind: 'mode',
  group,
  value,
});
export const copyToken = (command: string): Token => ({ key: `copy:${command}`, kind: 'copy', value: command });

/** An action described as an ordered prefix plus a set of tokens that can be chosen in any order. */
export interface ActionPath {
  prefix: Token[];
  set: Token[];
}

type Flat = Record<string, unknown>;

function pathOfCommand(p: Flat, command: string): { prefix: Token[]; set: Token[] } | null {
  const num = (v: unknown): number => v as number;
  switch (command) {
    case 'SEE_OWN':
      // Two own cards, in any order; a lone card when only one is left.
      if (typeof p.slot2 === 'number') return { prefix: [], set: [slotToken(0, num(p.slot)), slotToken(0, num(p.slot2))] };
      return { prefix: [slotToken(0, num(p.slot))], set: [] };
    case 'WIPEOUT':
      return { prefix: [slotToken(0, num(p.slot))], set: [] };
    case 'PEEK_OTHER':
      return { prefix: [slotToken(num(p.targetPlayer), num(p.slot))], set: [] };
    case 'EXCHANGE':
      return {
        prefix: [slotToken(0, num(p.ownSlot)), slotToken(num(p.targetPlayer), num(p.targetSlot))],
        set: [],
      };
    case 'TAKE_A_ROUND': {
      const picks = p.picks as { player: number; slot: number }[];
      return { prefix: [], set: picks.map((k) => slotToken(k.player, k.slot)) };
    }
    case 'MESS_UP':
      return { prefix: [playerToken(num(p.targetPlayer))], set: [] };
    case 'GIVE_ONLY':
      return { prefix: [slotToken(0, num(p.ownSlot)), playerToken(num(p.targetPlayer))], set: [] };
    case 'SWAP_AND_SEE':
      // No target: the card shows you your own hand, and the reorder is the decision step.
      return { prefix: [], set: [] };
    default:
      return null;
  }
}

const pathCache = new WeakMap<Action, ActionPath | null>();

/** The tokens that pick an action out of a list, or null when the action is not a selectable one. */
export function actionPath(action: Action): ActionPath | null {
  if (pathCache.has(action)) return pathCache.get(action) ?? null;
  const path = computeActionPath(action);
  pathCache.set(action, path);
  return path;
}

function computeActionPath(action: Action): ActionPath | null {
  switch (action.type) {
    case 'RESOLVE_COMMAND': {
      const params = action.params as CommandParams & Flat;
      const flat = params as unknown as Flat;
      if (flat.command === 'ITS_UP_TO_YOU') {
        const inner = pathOfCommand(flat, flat.copyCommand as string);
        if (!inner) return null;
        return { prefix: [copyToken(flat.copyCommand as string), ...inner.prefix], set: inner.set };
      }
      return pathOfCommand(flat, flat.command as string);
    }
    case 'SWAP_AND_SEE_DECISION':
      // Two own slots, in any order: the pair decides the action.
      return { prefix: [], set: [slotToken(0, action.a), slotToken(0, action.b)] };
    case 'GUESS_THIEF':
      return { prefix: [playerToken(action.suspect)], set: [] };
    case 'PASS_THIEF':
      return { prefix: [], set: [] };
    case 'KEEP_DRAWN':
      return { prefix: [slotToken(0, action.slotIndex)], set: [] };
    default:
      return null;
  }
}

/** Does the action agree with the tokens chosen so far? */
function agrees(path: ActionPath, chosen: readonly Token[]): boolean {
  const pre = path.prefix;
  const n = Math.min(chosen.length, pre.length);
  for (let i = 0; i < n; i++) if (pre[i]!.key !== chosen[i]!.key) return false;
  if (chosen.length <= pre.length) return true;
  const rest = chosen.slice(pre.length);
  const allowed = new Set(path.set.map((t) => t.key));
  const seen = new Set<string>();
  for (const t of rest) {
    if (!allowed.has(t.key) || seen.has(t.key)) return false;
    seen.add(t.key);
  }
  return true;
}

function isComplete(path: ActionPath, chosen: readonly Token[]): boolean {
  return chosen.length === path.prefix.length + path.set.length;
}

function nextTokens(path: ActionPath, chosen: readonly Token[]): Token[] {
  if (chosen.length < path.prefix.length) return [path.prefix[chosen.length]!];
  const taken = new Set(chosen.slice(path.prefix.length).map((t) => t.key));
  return path.set.filter((t) => !taken.has(t.key));
}

export type SelectionStep =
  | { kind: 'done'; action: Action }
  | { kind: 'choose'; options: Token[]; candidates: Action[] }
  | { kind: 'none' };

/**
 * Filters `legal` with the tokens chosen so far.
 * - "done": exactly one complete action is left (when several complete ones remain the first is used).
 * - "choose": the next tokens that keep at least one action alive.
 * - "none": nothing agrees (the chosen tokens are not a prefix of any legal action).
 */
export function resolveSelection(legal: readonly Action[], chosen: readonly Token[]): SelectionStep {
  const candidates: { action: Action; path: ActionPath }[] = [];
  for (const action of legal) {
    const path = actionPath(action);
    if (path && agrees(path, chosen)) candidates.push({ action, path });
  }
  if (candidates.length === 0) return { kind: 'none' };
  const complete = candidates.filter((c) => isComplete(c.path, chosen));
  if (complete.length > 0 && complete.length === candidates.length) {
    return { kind: 'done', action: complete[0]!.action };
  }
  const options = new Map<string, Token>();
  for (const c of candidates) {
    if (isComplete(c.path, chosen)) continue;
    for (const t of nextTokens(c.path, chosen)) options.set(t.key, t);
  }
  return { kind: 'choose', options: [...options.values()], candidates: candidates.map((c) => c.action) };
}

/** Adds a token when it is one of the offered options. Returns the new chosen list, or null for an illegal tap. */
export function pushToken(legal: readonly Action[], chosen: readonly Token[], token: Token): Token[] | null {
  const step = resolveSelection(legal, chosen);
  if (step.kind !== 'choose') return null;
  if (!step.options.some((o) => o.key === token.key)) return null;
  return [...chosen, token];
}

/** Which token does a tap on a slot or on a seat stand for? A slot token wins over a player token. */
export function tokenForPress(options: readonly Token[], player: PlayerId, slot: number | null): Token | null {
  if (slot !== null) {
    const bySlot = options.find((o) => o.kind === 'slot' && o.player === player && o.slot === slot);
    if (bySlot) return bySlot;
  }
  return options.find((o) => o.kind === 'player' && o.player === player) ?? null;
}

// ---- TURN_START helpers -----------------------------------------------------

export interface TurnStartOptions {
  canDraw: boolean;
  canCallReady: boolean;
  /** Slots of the human that have a "take discard" and/or "match" action. */
  slotMenus: Map<number, Action[]>;
}

export function turnStartOptions(legal: readonly Action[]): TurnStartOptions {
  const slotMenus = new Map<number, Action[]>();
  for (const a of legal) {
    if (a.type === 'TAKE_DISCARD' || a.type === 'MATCH') {
      const list = slotMenus.get(a.slotIndex) ?? [];
      list.push(a);
      slotMenus.set(a.slotIndex, list);
    }
  }
  return {
    canDraw: legal.some((a) => a.type === 'DRAW'),
    canCallReady: legal.some((a) => a.type === 'CALL_READY'),
    slotMenus,
  };
}

export interface DrawnDecisionOptions {
  canDiscard: boolean;
  keepSlots: Set<number>;
}

export function drawnDecisionOptions(legal: readonly Action[]): DrawnDecisionOptions {
  const keepSlots = new Set<number>();
  for (const a of legal) if (a.type === 'KEEP_DRAWN') keepSlots.add(a.slotIndex);
  return { canDiscard: legal.some((a) => a.type === 'DISCARD_DRAWN'), keepSlots };
}

export function findAction(legal: readonly Action[], type: Action['type']): Action | null {
  return legal.find((a) => a.type === type) ?? null;
}

// ---- Instruction text -------------------------------------------------------

export type InstructionKey =
  | 'instr.SEE_OWN'
  | 'instr.PEEK_OTHER'
  | 'instr.EXCHANGE.own'
  | 'instr.EXCHANGE.target'
  | 'instr.WIPEOUT'
  | 'instr.TAKE_A_ROUND'
  | 'instr.MESS_UP'
  | 'instr.GIVE_ONLY.own'
  | 'instr.GIVE_ONLY.target'
  | 'instr.SWAP_AND_SEE'
  | 'instr.SWAP_AND_SEE.reorder'
  | 'instr.SWAP_AND_SEE.reorder2'
  | 'instr.ITS_UP_TO_YOU.copy';

const SIMPLE_COMMANDS = new Set(['SEE_OWN', 'PEEK_OTHER', 'WIPEOUT', 'MESS_UP', 'TAKE_A_ROUND', 'SWAP_AND_SEE']);

/**
 * The one-line instruction for the pending command, given the pending command, its step and the tokens chosen
 * so far. Pure: it only reads the command name.
 */
export function instructionFor(
  command: string,
  step: 'RESOLVE' | 'SWAP_DECISION',
  chosen: readonly Token[],
): InstructionKey {
  if (step === 'SWAP_DECISION') {
    return chosen.length === 0 ? 'instr.SWAP_AND_SEE.reorder' : 'instr.SWAP_AND_SEE.reorder2';
  }
  let effective = command;
  let rest = chosen;
  if (command === 'ITS_UP_TO_YOU') {
    const copy = chosen.find((t) => t.kind === 'copy');
    if (!copy) return 'instr.ITS_UP_TO_YOU.copy';
    effective = copy.value as string;
    rest = chosen.slice(1);
  }
  if (SIMPLE_COMMANDS.has(effective)) return `instr.${effective}` as InstructionKey;
  switch (effective) {
    case 'EXCHANGE':
      return rest.length === 0 ? 'instr.EXCHANGE.own' : 'instr.EXCHANGE.target';
    case 'GIVE_ONLY':
      return rest.length === 0 ? 'instr.GIVE_ONLY.own' : 'instr.GIVE_ONLY.target';
    default:
      return 'instr.SEE_OWN';
  }
}

// ---- TAKE_A_ROUND one_each completion --------------------------------------

/**
 * The engine caps the listed TAKE_A_ROUND "one_each" combinations at 64 (any valid combination is still accepted
 * by applyAction). With 4 players that list does not offer every slot, so the UI rebuilds the full list from the
 * public hand sizes. The rebuilt actions have exactly the same shape as the engine's.
 */
const completeCache = new WeakMap<readonly Action[], { key: string; result: Action[] }>();

export function completeTakeARound(legal: readonly Action[], handSizes: readonly number[]): Action[] {
  const key = handSizes.join(',');
  const hit = completeCache.get(legal);
  if (hit && hit.key === key) return hit.result;
  const result = buildTakeARound(legal, handSizes);
  completeCache.set(legal, { key, result });
  return result;
}

function buildTakeARound(legal: readonly Action[], handSizes: readonly number[]): Action[] {
  const sample = legal.find((a) => {
    if (a.type !== 'RESOLVE_COMMAND') return false;
    const p = a.params as unknown as Flat;
    return Array.isArray(p.picks) && (p.command === 'TAKE_A_ROUND' || p.copyCommand === 'TAKE_A_ROUND');
  });
  if (!sample || sample.type !== 'RESOLVE_COMMAND') return legal.slice();
  const wrapper = sample.params as unknown as Flat;
  const players = handSizes.map((n, p) => ({ p, n })).filter((x) => x.n > 0);
  let combos: { player: number; slot: number }[][] = [[]];
  for (const { p, n } of players) {
    const next: { player: number; slot: number }[][] = [];
    for (const base of combos) for (let slot = 0; slot < n; slot++) next.push([...base, { player: p, slot }]);
    combos = next;
  }
  const isOneEach = (a: Action): boolean => {
    if (a.type !== 'RESOLVE_COMMAND') return false;
    const p = a.params as unknown as Flat;
    return Array.isArray(p.picks) && (p.command === 'TAKE_A_ROUND' || p.copyCommand === 'TAKE_A_ROUND');
  };
  const rest = legal.filter((a) => !isOneEach(a));
  const rebuilt = combos.map(
    (picks) => ({ type: 'RESOLVE_COMMAND', params: { ...wrapper, picks } }) as unknown as Action,
  );
  return [...rest, ...rebuilt];
}
