import { describe, expect, it } from "vitest";
import { buildDeck } from "../src/index";

describe("deck", () => {
  const deck = buildDeck();
  it("has 68 cards with unique ids", () => {
    expect(deck).toHaveLength(68);
    expect(new Set(deck.map((c) => c.id)).size).toBe(68);
  });
  it("has exactly 47 number cards with the right counts and content keys", () => {
    const numbers = deck.filter((c) => c.kind === "number");
    expect(numbers).toHaveLength(47);
    const count = (v: number) => numbers.filter((c) => c.value === v).length;
    expect(count(-1)).toBe(1);
    expect(count(0)).toBe(2);
    for (let v = 1; v <= 10; v++) expect(count(v)).toBe(4);
    expect(count(30)).toBe(4);
    const key = (v: number) => numbers.find((c) => c.value === v)!.contentKey;
    expect(key(-1)).toBe("jesus");
    expect(key(0)).toBe("mary");
    expect(key(1)).toBe("john_baptist");
    expect(key(10)).toBe("ten_virgins");
    expect(key(30)).toBe("judas");
    expect(numbers.every((c) => c.rankKey === `n:${c.value}` && c.command === undefined)).toBe(true);
  });
  it("has 21 command cards with the right counts, keys and value 10", () => {
    const commands = deck.filter((c) => c.kind === "command");
    expect(commands).toHaveLength(21);
    const expected: Record<string, [number, string]> = {
      SEE_OWN: [4, "peter"],
      PEEK_OTHER: [4, "thomas"],
      EXCHANGE: [4, "zacchaeus"],
      WIPEOUT: [2, "mary_magdalene"],
      TAKE_A_ROUND: [2, "mark"],
      MESS_UP: [1, "scribes_pharisees"],
      GIVE_ONLY: [1, "matthew"],
      ITS_UP_TO_YOU: [1, "adam_eve"],
      SWAP_AND_SEE: [1, "paul"],
      THIEF: [1, "demas"],
    };
    for (const [cmd, [n, key]] of Object.entries(expected)) {
      const cards = commands.filter((c) => c.command === cmd);
      expect(cards).toHaveLength(n);
      expect(cards.every((c) => c.contentKey === key && c.rankKey === `c:${cmd}` && c.value === 10)).toBe(true);
    }
  });
});

describe("deck: David's Dec 11, 2026 printing list", () => {
  // Transcribed from the image he sent: "4 copy from each card / 2 copies / 1 copy".
  const PRINTING: Record<string, number> = {
    "c:EXCHANGE": 4, // خد وهات - زكّا العشّار
    "c:SEE_OWN": 4, // بص في ورقتك - بطرس
    "c:PEEK_OTHER": 4, // بص في ورقة غيرك - توما
    "n:30": 4, // يهوذا الإسخريوطي
    "n:1": 4,
    "n:2": 4,
    "n:3": 4,
    "n:4": 4,
    "n:5": 4,
    "n:6": 4,
    "n:7": 4,
    "n:8": 4,
    "n:9": 4,
    "n:10": 4,
    "n:0": 2, // العدرا مريم
    "c:WIPEOUT": 2, // بصرة - مريم المجدلية
    "c:TAKE_A_ROUND": 2, // كعب داير - مرقس
    "n:-1": 1, // السيد المسيح
    "c:THIEF": 1, // الحرامي - ديماس
    "c:GIVE_ONLY": 1, // خد بس - متّى
    "c:SWAP_AND_SEE": 1, // شوف وبدّل - بولس
    "c:ITS_UP_TO_YOU": 1, // علي كيفك - آدم وحوا
    "c:MESS_UP": 1, // الكتبة والفريسيين
  };
  const deck = buildDeck();
  it("matches the printed counts for every card, and adds up to 68", () => {
    const counts = new Map<string, number>();
    for (const c of deck) counts.set(c.rankKey, (counts.get(c.rankKey) ?? 0) + 1);
    for (const [rankKey, n] of Object.entries(PRINTING)) expect([rankKey, counts.get(rankKey)]).toEqual([rankKey, n]);
    expect([...counts.keys()].sort()).toEqual(Object.keys(PRINTING).sort());
    expect(Object.values(PRINTING).reduce((a, b) => a + b, 0)).toBe(68);
    expect(deck).toHaveLength(68);
  });
});
