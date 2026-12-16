import type { Card, CommandType } from "./types";

const NUMBER_SPEC: { value: number; count: number; key: string }[] = [
  { value: -1, count: 1, key: "jesus" },
  { value: 0, count: 2, key: "mary" },
  { value: 1, count: 4, key: "john_baptist" },
  { value: 2, count: 4, key: "widow_mites" },
  { value: 3, count: 4, key: "theophany" },
  { value: 4, count: 4, key: "lazarus" },
  { value: 5, count: 4, key: "feeding_5000" },
  { value: 6, count: 4, key: "cana" },
  { value: 7, count: 4, key: "sacraments" },
  { value: 8, count: 4, key: "resurrection_appearances" },
  { value: 9, count: 4, key: "fruit_of_spirit" },
  { value: 10, count: 4, key: "ten_virgins" },
  { value: 30, count: 4, key: "judas" },
];

const COMMAND_SPEC: { command: CommandType; count: number; key: string }[] = [
  { command: "SEE_OWN", count: 4, key: "peter" },
  { command: "PEEK_OTHER", count: 4, key: "thomas" },
  { command: "EXCHANGE", count: 4, key: "zacchaeus" },
  { command: "WIPEOUT", count: 2, key: "mary_magdalene" },
  { command: "TAKE_A_ROUND", count: 2, key: "mark" },
  { command: "MESS_UP", count: 1, key: "scribes_pharisees" },
  { command: "GIVE_ONLY", count: 1, key: "matthew" },
  { command: "ITS_UP_TO_YOU", count: 1, key: "adam_eve" },
  { command: "SWAP_AND_SEE", count: 1, key: "paul" },
  { command: "THIEF", count: 1, key: "demas" },
];

export const COMMAND_CARD_VALUE = 10;
export const DECK_SIZE = 68;

/** Builds the 68-card deck in a fixed canonical order (unshuffled). */
export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const spec of NUMBER_SPEC) {
    for (let copy = 1; copy <= spec.count; copy++) {
      deck.push({
        id: `n${spec.value}_${copy}`,
        kind: "number",
        value: spec.value,
        contentKey: spec.key,
        rankKey: `n:${spec.value}`,
      });
    }
  }
  for (const spec of COMMAND_SPEC) {
    for (let copy = 1; copy <= spec.count; copy++) {
      deck.push({
        id: `c_${spec.command}_${copy}`,
        kind: "command",
        value: COMMAND_CARD_VALUE,
        command: spec.command,
        contentKey: spec.key,
        rankKey: `c:${spec.command}`,
      });
    }
  }
  return deck;
}

const DECK_INDEX: ReadonlyMap<string, Card> = new Map(buildDeck().map((c) => [c.id, c]));

/** Looks up a card definition by id. Throws only on a corrupted id (internal invariant). */
export function getCard(id: string): Card {
  const card = DECK_INDEX.get(id);
  if (!card) throw new Error(`Unknown card id: ${id}`);
  return card;
}

export function canonicalDeckIds(): string[] {
  return buildDeck().map((c) => c.id);
}
