// Validation for gog/content/cards.json. Run: node gog/content/validate.test.mjs
// EXPECTED below is the deck table. It is also checked against the engine's src/cards.ts by
// gog/engine/tests/content.test.ts, which reads this file; run both after editing the content.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const cards = JSON.parse(readFileSync(new URL('./cards.json', import.meta.url), 'utf8'));
const EXPECTED = {"jesus": ["number", -1, null], "mary": ["number", 0, null], "john_baptist": ["number", 1, null], "widow_mites": ["number", 2, null], "theophany": ["number", 3, null], "lazarus": ["number", 4, null], "feeding_5000": ["number", 5, null], "cana": ["number", 6, null], "sacraments": ["number", 7, null], "resurrection_appearances": ["number", 8, null], "fruit_of_spirit": ["number", 9, null], "ten_virgins": ["number", 10, null], "judas": ["number", 30, null], "adam_eve": ["command", 10, "ITS_UP_TO_YOU"], "scribes_pharisees": ["command", 10, "MESS_UP"], "mark": ["command", 10, "TAKE_A_ROUND"], "matthew": ["command", 10, "GIVE_ONLY"], "peter": ["command", 10, "SEE_OWN"], "paul": ["command", 10, "SWAP_AND_SEE"], "thomas": ["command", 10, "PEEK_OTHER"], "demas": ["command", 10, "THIEF"], "zacchaeus": ["command", 10, "EXCHANGE"], "mary_magdalene": ["command", 10, "WIPEOUT"]};
const BULLET_SNAPSHOT = {"jesus": 7, "mary": 5, "john_baptist": 8, "widow_mites": 10, "theophany": 10, "lazarus": 10, "feeding_5000": 10, "cana": 10, "sacraments": 8, "resurrection_appearances": 12, "fruit_of_spirit": 10, "ten_virgins": 10, "judas": 10, "adam_eve": 10, "scribes_pharisees": null, "mark": 5, "matthew": 6, "peter": 5, "paul": 10, "thomas": 5, "demas": 5, "zacchaeus": 10, "mary_magdalene": 7};
const EXPECTED_COPIES = {"jesus": 1, "mary": 2, "john_baptist": 4, "widow_mites": 4, "theophany": 4, "lazarus": 4, "feeding_5000": 4, "cana": 4, "sacraments": 4, "resurrection_appearances": 4, "fruit_of_spirit": 4, "ten_virgins": 4, "judas": 4, "adam_eve": 1, "scribes_pharisees": 1, "mark": 2, "matthew": 1, "peter": 4, "paul": 1, "thomas": 4, "demas": 1, "zacchaeus": 4, "mary_magdalene": 2};
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };
ok('23 cards', () => assert.equal(cards.length, 23));
ok('every contentKey exactly once', () => {
  const keys = cards.map(c => c.contentKey);
  assert.equal(new Set(keys).size, 23);
  assert.deepEqual([...keys].sort(), Object.keys(EXPECTED).sort());
});
ok('copies per design match the printing breakdown and sum to 68', () => {
  for (const c of cards) assert.equal(c.copies, EXPECTED_COPIES[c.contentKey], c.contentKey);
  assert.equal(cards.reduce((t, c) => t + c.copies, 0), 68);
});
ok('kind/value/command match', () => { for (const c of cards) assert.deepEqual([c.kind, c.value, c.command], EXPECTED[c.contentKey], c.contentKey); });
ok('printedTitle/printedText non-empty', () => { for (const c of cards) { assert.ok(c.printedTitle.trim(), c.contentKey); assert.ok(c.printedText.trim(), c.contentKey); } });
ok('info null only for scribes_pharisees', () => { for (const c of cards) assert.equal(c.info === null, c.contentKey === 'scribes_pharisees', c.contentKey); });
ok('info shape + non-empty bullets, pages.info null iff info null', () => { for (const c of cards) { assert.equal(c.pages.info === null, c.info === null); if (c.info) { assert.ok(c.info.heading.trim()); assert.ok(c.info.bullets.every(b => b.trim())); } } });
ok('bullet counts snapshot', () => { for (const c of cards) assert.equal(c.info ? c.info.bullets.length : null, BULLET_SNAPSHOT[c.contentKey], c.contentKey); });
ok('story: present exactly when info is, and equal to the profile text', () => {
  for (const c of cards) {
    assert.equal(c.story === null, c.info === null, c.contentKey);
    if (c.info) {
      assert.equal(c.story.title, c.info.heading, c.contentKey);
      assert.equal(c.story.body, c.info.bullets.join('\n\n'), c.contentKey);
      assert.ok(c.story.body.trim().length > 20, c.contentKey);
    }
  }
});
ok('story: only the scribes and the Pharisees are still missing', () => {
  assert.deepEqual(cards.filter(c => c.story === null).map(c => c.contentKey), ['scribes_pharisees']);
});
console.log(`%d checks passed`, n);
