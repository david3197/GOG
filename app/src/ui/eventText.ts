import type { GameEvent } from 'gog-engine';
import { cardInfoFromId, cardTitle } from '../content/cardContent';
import type { Language, TParams, TranslationKey } from '../i18n';

export type Translate = (key: TranslationKey, params?: TParams) => string;

export function seatName(seat: number, t: Translate): string {
  return seat === 0 ? t('seat.you') : t('seat.bot', { n: seat });
}

export function cardName(cardId: unknown, lang: Language): string {
  if (typeof cardId !== 'string') return '?';
  const info = cardInfoFromId(cardId);
  if (!info) return cardId;
  const title = cardTitle(info.contentKey, lang);
  return info.kind === 'number' ? `${title} (${info.value})` : title;
}

/** One log line for an event the human may see, or null for events that are not worth a line. */
export function describeEvent(event: GameEvent, t: Translate, lang: Language): string | null {
  const d = event.data;
  const player = (v: unknown): string => seatName(typeof v === 'number' ? v : -1, t);
  const command = (v: unknown): string => (typeof v === 'string' ? t(`command.${v}` as TranslationKey) : '?');
  switch (event.type) {
    case 'DRAW_PERFORMED':
      return t('log.drawPerformed', { player: player(d.player) });
    case 'CARD_DISCARDED':
      return t('log.discarded', { player: player(d.player), card: cardName(d.cardId, lang) });
    case 'DISCARD_TAKEN':
      return t('log.discardTaken', {
        player: player(d.player),
        taken: cardName(d.takenCardId, lang),
        replaced: cardName(d.discardedCardId, lang),
      });
    case 'MATCH_SUCCEEDED':
      return t('log.matchOk', { player: player(d.player), card: cardName(d.cardId, lang) });
    case 'MATCH_FAILED':
      return t('log.matchFail', {
        player: player(d.player),
        card: cardName(d.cardId, lang),
        penalty: typeof d.penalty === 'number' ? d.penalty : 0,
      });
    case 'READY_CALLED':
      return t('log.ready', { player: player(d.caller) });
    case 'COMMAND_PENDING':
      return t('log.commandPending', { player: player(d.player), command: command(d.command) });
    case 'COMMAND_RESOLVED':
      return t('log.commandResolved', { player: player(d.actor), command: command(d.command) });
    case 'COMMAND_SKIPPED':
      return t('log.commandSkipped', { player: player(d.player), command: command(d.command) });
    case 'TURN_SKIPPED':
      return t('log.turnSkipped', { player: player(d.player) });
    case 'THIEF_GUESS_REQUIRED':
      return t('log.thiefGuess', { player: player(d.caller) });
    case 'ROUND_STARTED':
      return t('log.roundStarted', { round: typeof d.round === 'number' ? d.round : 0 });
    case 'DRAW_PILE_RESHUFFLED':
      return t('log.reshuffled');
    case 'SWAP_AND_SEE_DONE':
      return t('log.swapDone', { player: player(d.actor) });
    default:
      return null;
  }
}

export interface Reveal {
  player: number;
  slot: number;
  cardId: string;
  /** The two cards shown at the start of a round have their own Start screen, so no pop-up for them. */
  src?: 'initial' | 'eye';
}

/**
 * Private reveals contained in events (the human's own peeks). The caller passes only events the human may see
 * (the controller already filtered them with eventsVisibleTo).
 */
export function extractReveals(events: readonly GameEvent[]): Reveal[] {
  const out: Reveal[] = [];
  for (const e of events) {
    const d = e.data;
    if (e.type === 'COMMAND_SEE_OWN' && typeof d.slot === 'number' && typeof d.cardId === 'string') {
      out.push({ player: 0, slot: d.slot, cardId: d.cardId });
      if (typeof d.slot2 === 'number' && typeof d.cardId2 === 'string') out.push({ player: 0, slot: d.slot2, cardId: d.cardId2 });
    } else if (e.type === 'COMMAND_RESOLVED') {
      // What everybody may see of a look: an eye on the card that was looked at, never the card.
      const eye = (player: unknown, slot: unknown): void => {
        if (typeof player === 'number' && typeof slot === 'number') out.push({ player, slot, cardId: '', src: 'eye' });
      };
      if (d.command === 'SEE_OWN') {
        eye(d.actor, d.slot);
        eye(d.actor, d.slot2);
      } else if (d.command === 'PEEK_OTHER') eye(d.targetPlayer, d.slot);
      else if (d.command === 'TAKE_A_ROUND' && Array.isArray(d.picks)) {
        for (const k of d.picks as { player: number; slot: number }[]) eye(k.player, k.slot);
      }
    } else if (
      e.type === 'COMMAND_PEEK' &&
      typeof d.targetPlayer === 'number' &&
      typeof d.slot === 'number' &&
      typeof d.cardId === 'string'
    ) {
      out.push({ player: d.targetPlayer, slot: d.slot, cardId: d.cardId });
    } else if (e.type === 'COMMAND_SWAP_AND_SEE' && Array.isArray(d.cards)) {
      for (const c of d.cards as { slot: number; cardId: string }[]) {
        out.push({ player: 0, slot: c.slot, cardId: c.cardId });
      }
    } else if (e.type === 'COMMAND_TAKE_A_ROUND' && Array.isArray(d.cards)) {
      for (const c of d.cards as { player: number; slot: number; cardId: string }[]) {
        out.push({ player: c.player, slot: c.slot, cardId: c.cardId });
      }
    } else if (e.type === 'INITIAL_PEEK' && Array.isArray(d.cards)) {
      for (const c of d.cards as { slot: number; cardId: string }[]) {
        out.push({ player: 0, slot: c.slot, cardId: c.cardId, src: 'initial' });
      }
    }
  }
  return out;
}
