import { getCard } from "./cards";
import { shuffleInState } from "./rng";
import type {
  Action,
  CommandParams,
  CopyableCommand,
  CopyableParams,
  GameEvent,
  GameState,
  ItsUpToYouParams,
  PlayerId,
  RevealSource,
} from "./types";

export interface Ctx {
  s: GameState;
  events: GameEvent[];
}

export type CmdResult = { ok: false; error: string } | { ok: true; awaitDecision: boolean };

const COPYABLE: readonly CopyableCommand[] = [
  "SEE_OWN",
  "PEEK_OTHER",
  "EXCHANGE",
  "WIPEOUT",
  "TAKE_A_ROUND",
  "MESS_UP",
  "GIVE_ONLY",
  "SWAP_AND_SEE",
];

const MAX_ENUMERATED_COMBOS = 64;

const fail = (error: string): CmdResult => ({ ok: false, error });
const done: CmdResult = { ok: true, awaitDecision: false };

export function emit(ctx: Ctx, type: string, visibleTo: "all" | PlayerId[], data: Record<string, unknown>): void {
  ctx.events.push({ type, visibleTo, data });
}

function isPlayer(s: GameState, p: unknown): p is PlayerId {
  return typeof p === "number" && Number.isInteger(p) && p >= 0 && p < s.config.playerCount;
}

export function isSlot(s: GameState, p: unknown, slot: unknown): boolean {
  return isPlayer(s, p) && typeof slot === "number" && Number.isInteger(slot) && slot >= 0 && slot < (s.hands[p]?.length ?? 0);
}

/** Records a temporary look for one viewer. The memory (knownBy) is separate and permanent. */
export function addReveal(s: GameState, viewer: PlayerId, player: PlayerId, slot: number, source: RevealSource): void {
  const seq = (s.revealSeq ?? 0) + 1;
  s.revealSeq = seq;
  (s.reveals ??= []).push({ seq, viewer, player, slot, cardId: s.hands[player]![slot]!.cardId, source });
}

function learn(s: GameState, player: PlayerId, slot: number, who: PlayerId, source: RevealSource): void {
  const sl = s.hands[player]![slot]!;
  if (!sl.knownBy.includes(who)) sl.knownBy.push(who);
  addReveal(s, who, player, slot, source);
}

function allPlayers(s: GameState): PlayerId[] {
  return Array.from({ length: s.config.playerCount }, (_, i) => i);
}

function others(s: GameState, actor: PlayerId): PlayerId[] {
  return allPlayers(s).filter((p) => p !== actor);
}

function handSize(s: GameState, p: PlayerId): number {
  return s.hands[p]!.length;
}

function slotsOf(s: GameState, p: PlayerId): number[] {
  return Array.from({ length: handSize(s, p) }, (_, i) => i);
}

/** Command types currently available to ITS_UP_TO_YOU (command cards in the discard pile). */
export function availableCopyTargets(s: GameState): CopyableCommand[] {
  const present = new Set<string>();
  for (const id of s.discardPile) {
    const c = getCard(id);
    if (c.command) present.add(c.command);
  }
  return COPYABLE.filter((t) => present.has(t));
}

// ---- Resolution --------------------------------------------------------

/** Resolves a RESOLVE_COMMAND for the pending command. Mutates ctx.s (a private clone). */
export function resolveCommand(ctx: Ctx, actor: PlayerId, params: CommandParams): CmdResult {
  const pending = ctx.s.pending;
  if (!pending || pending.step !== "RESOLVE") return fail("No command is waiting to be resolved");
  if (!params || typeof params !== "object") return fail("Missing command params");
  if (params.command !== pending.command) {
    return fail(`Pending command is ${pending.command}, got params for ${String(params.command)}`);
  }
  if (params.command === "ITS_UP_TO_YOU") {
    const copy = params.copyCommand;
    if (!availableCopyTargets(ctx.s).includes(copy)) {
      return fail(`ITS_UP_TO_YOU cannot copy ${String(copy)}: no such command card in the discard pile`);
    }
    const { command: _ignored, copyCommand, ...rest } = params;
    void _ignored;
    const inner = { command: copyCommand, ...rest } as unknown as CopyableParams;
    return applyPower(ctx, actor, inner);
  }
  return applyPower(ctx, actor, params);
}

function applyPower(ctx: Ctx, actor: PlayerId, p: CopyableParams): CmdResult {
  const s = ctx.s;
  switch (p.command) {
    case "SEE_OWN": {
      if (!isSlot(s, actor, p.slot)) return fail("Invalid own slot");
      if (p.slot2 !== undefined && (!isSlot(s, actor, p.slot2) || p.slot2 === p.slot)) return fail("Invalid second own slot");
      learn(s, actor, p.slot, actor, "SEE_OWN");
      const data: Record<string, unknown> = { slot: p.slot, cardId: s.hands[actor]![p.slot]!.cardId };
      const pub: Record<string, unknown> = { command: p.command, actor, slot: p.slot };
      if (p.slot2 !== undefined) {
        learn(s, actor, p.slot2, actor, "SEE_OWN");
        data.slot2 = p.slot2;
        data.cardId2 = s.hands[actor]![p.slot2]!.cardId;
        pub.slot2 = p.slot2;
      }
      emit(ctx, "COMMAND_SEE_OWN", [actor], data);
      emit(ctx, "COMMAND_RESOLVED", "all", pub);
      return done;
    }
    case "PEEK_OTHER": {
      if (!isPlayer(s, p.targetPlayer) || p.targetPlayer === actor) return fail("Target must be another player");
      if (!isSlot(s, p.targetPlayer, p.slot)) return fail("Invalid target slot");
      learn(s, p.targetPlayer, p.slot, actor, "PEEK_OTHER");
      emit(ctx, "COMMAND_PEEK", [actor], {
        targetPlayer: p.targetPlayer,
        slot: p.slot,
        cardId: s.hands[p.targetPlayer]![p.slot]!.cardId,
      });
      emit(ctx, "COMMAND_RESOLVED", "all", { command: p.command, actor, targetPlayer: p.targetPlayer, slot: p.slot });
      return done;
    }
    case "EXCHANGE": {
      if (!isPlayer(s, p.targetPlayer) || p.targetPlayer === actor) return fail("Target must be another player");
      if (!isSlot(s, actor, p.ownSlot)) return fail("Invalid own slot");
      if (!isSlot(s, p.targetPlayer, p.targetSlot)) return fail("Invalid target slot");
      const mine = s.hands[actor]!;
      const theirs = s.hands[p.targetPlayer]!;
      const tmp = mine[p.ownSlot]!;
      mine[p.ownSlot] = theirs[p.targetSlot]!;
      theirs[p.targetSlot] = tmp;
      emit(ctx, "COMMAND_RESOLVED", "all", {
        command: p.command,
        actor,
        ownSlot: p.ownSlot,
        targetPlayer: p.targetPlayer,
        targetSlot: p.targetSlot,
      });
      return done;
    }
    case "WIPEOUT": {
      if (!isSlot(s, actor, p.slot)) return fail("Invalid own slot");
      const [removed] = s.hands[actor]!.splice(p.slot, 1);
      s.discardPile.push(removed!.cardId);
      emit(ctx, "CARD_DISCARDED", "all", { player: actor, cardId: removed!.cardId, reason: "WIPEOUT" });
      emit(ctx, "COMMAND_RESOLVED", "all", { command: p.command, actor, slot: p.slot });
      return done;
    }
    case "TAKE_A_ROUND":
      return applyTakeARound(ctx, actor, p);
    case "MESS_UP": {
      if (!isPlayer(s, p.targetPlayer) || p.targetPlayer === actor) return fail("Target must be another player");
      if (handSize(s, p.targetPlayer) === 0) return fail("Target has no cards");
      const shuffled = shuffleInState(s, s.hands[p.targetPlayer]!);
      s.hands[p.targetPlayer] = shuffled.map((sl) => ({ cardId: sl.cardId, knownBy: [] }));
      emit(ctx, "COMMAND_RESOLVED", "all", { command: p.command, actor, targetPlayer: p.targetPlayer });
      return done;
    }
    case "GIVE_ONLY": {
      if (!isPlayer(s, p.targetPlayer) || p.targetPlayer === actor) return fail("Target must be another player");
      if (!isSlot(s, actor, p.ownSlot)) return fail("Invalid own slot");
      const [moved] = s.hands[actor]!.splice(p.ownSlot, 1);
      s.hands[p.targetPlayer]!.push(moved!);
      emit(ctx, "COMMAND_RESOLVED", "all", { command: p.command, actor, ownSlot: p.ownSlot, targetPlayer: p.targetPlayer });
      return done;
    }
    case "SWAP_AND_SEE": {
      // St Paul: look at every card of your own, then put them back in any order.
      if (handSize(s, actor) === 0) return fail("Your hand is empty: there is nothing to look at");
      const cards: { slot: number; cardId: string }[] = [];
      for (const slot of slotsOf(s, actor)) {
        learn(s, actor, slot, actor, "SWAP_AND_SEE");
        cards.push({ slot, cardId: s.hands[actor]![slot]!.cardId });
      }
      s.pending!.step = "SWAP_DECISION";
      emit(ctx, "COMMAND_SWAP_AND_SEE", [actor], { cards });
      emit(ctx, "SWAP_AND_SEE_WAITING", "all", { actor });
      return { ok: true, awaitDecision: true };
    }
  }
}

function applyTakeARound(ctx: Ctx, actor: PlayerId, p: Extract<CopyableParams, { command: "TAKE_A_ROUND" }>): CmdResult {
  const s = ctx.s;
  if (!Array.isArray(p.picks)) return fail("TAKE_A_ROUND needs a picks array");
  const expected = allPlayers(s).filter((q) => handSize(s, q) > 0);
  if (p.picks.length !== expected.length) {
    return fail("TAKE_A_ROUND needs exactly one pick from every player who has cards");
  }
  const picks: { player: PlayerId; slot: number }[] = [];
  const seen = new Set<PlayerId>();
  for (const pick of p.picks) {
    if (!pick || !isSlot(s, pick.player, pick.slot)) return fail("Invalid pick");
    if (seen.has(pick.player)) return fail("Only one pick per player");
    seen.add(pick.player);
    picks.push({ player: pick.player, slot: pick.slot });
  }
  const learned: { player: PlayerId; slot: number; cardId: string }[] = [];
  for (const pick of picks) {
    learn(s, pick.player, pick.slot, actor, "TAKE_A_ROUND");
    learned.push({ ...pick, cardId: s.hands[pick.player]![pick.slot]!.cardId });
  }
  emit(ctx, "COMMAND_TAKE_A_ROUND", [actor], { cards: learned });
  emit(ctx, "COMMAND_RESOLVED", "all", { command: "TAKE_A_ROUND", actor, picks });
  return done;
}

/** Resolves the SWAP_AND_SEE decision step: swap the positions of two of the actor's own cards. */
export function resolveSwapDecision(
  ctx: Ctx,
  actor: PlayerId,
  action: Extract<Action, { type: "SWAP_AND_SEE_DECISION" }>,
): CmdResult {
  const s = ctx.s;
  const pending = s.pending;
  if (!pending || pending.step !== "SWAP_DECISION") return fail("No SWAP_AND_SEE decision is pending");
  if (!isSlot(s, actor, action.a)) return fail("Invalid own slot");
  if (!isSlot(s, actor, action.b)) return fail("Invalid own slot");
  if (action.a === action.b) return fail("Choose two different slots");
  const mine = s.hands[actor]!;
  const tmp = mine[action.a]!;
  mine[action.a] = mine[action.b]!;
  mine[action.b] = tmp;
  emit(ctx, "SWAP_AND_SEE_DONE", "all", { actor, a: action.a, b: action.b });
  return done;
}

// ---- Enumeration (used by getLegalActions) -------------------------------

function enumerateOneEach(s: GameState): { player: PlayerId; slot: number }[][] {
  const players = allPlayers(s).filter((q) => handSize(s, q) > 0);
  let combos: { player: PlayerId; slot: number }[][] = [[]];
  for (const q of players) {
    const next: { player: PlayerId; slot: number }[][] = [];
    for (const base of combos) {
      for (const slot of slotsOf(s, q)) {
        if (next.length >= MAX_ENUMERATED_COMBOS) break;
        next.push([...base, { player: q, slot }]);
      }
    }
    combos = next;
  }
  return combos.filter((c) => c.length === players.length && players.length > 0);
}

export function enumerateParams(s: GameState, actor: PlayerId, type: CopyableCommand): CopyableParams[] {
  const out: CopyableParams[] = [];
  const mine = slotsOf(s, actor);
  switch (type) {
    case "SEE_OWN":
      // Two of your own cards (one when only one is left).
      if (mine.length < 2) for (const slot of mine) out.push({ command: "SEE_OWN", slot });
      else for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) out.push({ command: "SEE_OWN", slot: mine[i]!, slot2: mine[j]! });
      break;
    case "PEEK_OTHER":
      for (const t of others(s, actor))
        for (const slot of slotsOf(s, t)) out.push({ command: "PEEK_OTHER", targetPlayer: t, slot });
      break;
    case "EXCHANGE":
      for (const ownSlot of mine)
        for (const t of others(s, actor))
          for (const targetSlot of slotsOf(s, t)) out.push({ command: "EXCHANGE", ownSlot, targetPlayer: t, targetSlot });
      break;
    case "WIPEOUT":
      for (const slot of mine) out.push({ command: "WIPEOUT", slot });
      break;
    case "TAKE_A_ROUND":
      for (const picks of enumerateOneEach(s)) out.push({ command: "TAKE_A_ROUND", picks });
      break;
    case "MESS_UP":
      for (const t of others(s, actor))
        if (handSize(s, t) > 0) out.push({ command: "MESS_UP", targetPlayer: t });
      break;
    case "GIVE_ONLY":
      for (const ownSlot of mine)
        for (const t of others(s, actor)) out.push({ command: "GIVE_ONLY", ownSlot, targetPlayer: t });
      break;
    case "SWAP_AND_SEE":
      if (mine.length > 0) out.push({ command: "SWAP_AND_SEE" });
      break;
  }
  return out;
}

export function enumerateResolveActions(s: GameState, actor: PlayerId): Action[] {
  const pending = s.pending;
  if (!pending || pending.step !== "RESOLVE") return [];
  const out: Action[] = [];
  if (pending.command === "ITS_UP_TO_YOU") {
    for (const copy of availableCopyTargets(s)) {
      for (const p of enumerateParams(s, actor, copy)) {
        const { command, ...rest } = p;
        const params = { command: "ITS_UP_TO_YOU", copyCommand: command, ...rest } as unknown as ItsUpToYouParams;
        out.push({ type: "RESOLVE_COMMAND", params });
      }
    }
    return out;
  }
  for (const params of enumerateParams(s, actor, pending.command)) out.push({ type: "RESOLVE_COMMAND", params });
  return out;
}

export function enumerateDecisionActions(s: GameState, actor: PlayerId): Action[] {
  const pending = s.pending;
  if (!pending || pending.step !== "SWAP_DECISION") return [];
  const out: Action[] = [];
  const mine = slotsOf(s, actor);
  for (let i = 0; i < mine.length; i++) {
    for (let j = i + 1; j < mine.length; j++) {
      out.push({ type: "SWAP_AND_SEE_DECISION", a: mine[i]!, b: mine[j]! });
    }
  }
  return out;
}
