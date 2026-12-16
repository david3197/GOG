import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const BOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "bot");
const ALLOWED_OUTSIDE = new Set(["../types", "../cards", "../rng"]);

function specifiersOf(source: string): string[] {
  const out: string[] = [];
  for (const match of source.matchAll(/(?:from|import)\s+["']([^"']+)["']/g)) {
    if (match[1]) out.push(match[1]);
  }
  return out;
}

describe("bot.static: the bot module cannot reach the hidden state", () => {
  it("imports only ../types, ../cards, ../rng and its own files", () => {
    const files = readdirSync(BOT_DIR).filter((f) => f.endsWith(".ts"));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) {
      const source = readFileSync(join(BOT_DIR, file), "utf8");
      const specifiers = specifiersOf(source);
      expect(specifiers.length).toBeGreaterThan(0);
      for (const spec of specifiers) {
        expect(spec, `${file} imports ${spec}`).not.toMatch(/engine|legal|scoring|views/);
        const own = spec.startsWith("./") && files.includes(`${spec.slice(2)}.ts`);
        expect(ALLOWED_OUTSIDE.has(spec) || own, `${file} imports ${spec}`).toBe(true);
      }
    }
  });
});
