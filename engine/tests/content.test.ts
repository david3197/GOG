import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildDeck } from "../src/index";

/**
 * Cross-check between the rules engine's fixed deck (src/cards.ts) and the printed card
 * content (content/cards.json). They are two files that must never drift apart: the engine
 * decides what a card is worth and how many copies exist, the content file decides what the
 * QR/story screen shows and records the printing breakdown David sent on Dec 16, 2026.
 */
interface ContentCard {
  contentKey: string;
  /** Physical copies of this design in the 68-card deck (David's Dec 16, 2026 printing breakdown). */
  copies: number;
  kind: "number" | "command";
  value: number;
  command: string | null;
  printedTitle: string;
  printedText: string;
  story: { title: string; body: string } | null;
  qrPresent: boolean;
  info: { heading: string; bullets: string[] } | null;
}

const cards = JSON.parse(
  readFileSync(new URL("../../content/cards.json", import.meta.url), "utf8"),
) as ContentCard[];
const deck = buildDeck();

describe("content/cards.json against the engine deck", () => {
  it("has exactly one entry per contentKey of the deck, and no extras", () => {
    expect(cards).toHaveLength(23);
    const keys = cards.map((c) => c.contentKey);
    expect(new Set(keys).size).toBe(23);
    expect([...keys].sort()).toEqual([...new Set(deck.map((c) => c.contentKey))].sort());
  });

  it("agrees with the engine on kind, value and command of every card", () => {
    for (const entry of cards) {
      const copies = deck.filter((c) => c.contentKey === entry.contentKey);
      expect(copies.length).toBeGreaterThan(0);
      for (const card of copies) {
        expect([card.kind, card.value, card.command ?? null]).toEqual([entry.kind, entry.value, entry.command]);
      }
    }
  });

  it("the copies add up to the 68-card deck, design by design", () => {
    expect(cards.reduce((n, c) => n + c.copies, 0)).toBe(68);
    expect(deck).toHaveLength(68);
    for (const entry of cards) {
      expect([1, 2, 4]).toContain(entry.copies);
      expect(entry.copies).toBe(deck.filter((c) => c.contentKey === entry.contentKey).length);
    }
  });

  it("keeps David's breakdown: 4 copies of 14 designs, 2 of 3, 1 of 6", () => {
    const byCopies = (n: number) => cards.filter((c) => c.copies === n).map((c) => c.contentKey).sort();
    expect(byCopies(4)).toEqual(
      [
        "cana",
        "feeding_5000",
        "fruit_of_spirit",
        "john_baptist",
        "judas",
        "lazarus",
        "peter",
        "resurrection_appearances",
        "sacraments",
        "ten_virgins",
        "theophany",
        "thomas",
        "widow_mites",
        "zacchaeus",
      ].sort(),
    );
    expect(byCopies(2)).toEqual(["mark", "mary", "mary_magdalene"]);
    expect(byCopies(1)).toEqual(
      ["adam_eve", "demas", "jesus", "matthew", "paul", "scribes_pharisees"],
    );
  });

  it("every card has printed text and a QR marker", () => {
    for (const entry of cards) {
      expect(entry.printedTitle.trim()).not.toBe("");
      expect(entry.printedText.trim()).not.toBe("");
      expect(entry.qrPresent).toBe(true);
    }
  });

  it("the story field carries the character profile of every card that has one", () => {
    for (const entry of cards) {
      if (entry.info === null) {
        expect(entry.story).toBeNull();
        continue;
      }
      expect(entry.story).not.toBeNull();
      expect(entry.story!.title).toBe(entry.info.heading);
      expect(entry.story!.body).toBe(entry.info.bullets.join("\n\n"));
      expect(entry.story!.body.trim().length).toBeGreaterThan(20);
    }
  });

  it("only the scribes and the Pharisees still lack a story (David's text is needed)", () => {
    const missing = cards.filter((c) => c.story === null).map((c) => c.contentKey);
    expect(missing).toEqual(["scribes_pharisees"]);
  });
});
