# RULES_DIFF - Dec 11, 2026

What changed in this build against the one delivered on Dec 3, 2026, after David sent the rules in his
own words plus the printing list ("طبعًا: 4 نسخ / 2 نسخ / 1 نسخة"). Engine version goes from 1.0.0 to
1.1.0. Every assumption I had to make where his text was open is listed at the end.

## 1. The deck: no change, now pinned by a test

His printing list matches the deck the engine already built, card for card:

| copies | cards |
|--------|-------|
| 4 | exchange a card (Zacchaeus), see your card (St Peter), peek at another's card (St Thomas), 30 (Judas), every number card 1-10 |
| 2 | 0 (the Virgin Mary), wipeout one card (St Mary Magdalene), take a round (St Mark) |
| 1 | -1 (Jesus), the thief (Demas), give only (St Matthew), swap and see (St Paul), it's up to you (Adam and Eve), mess up another's cards (the scribes and the Pharisees) |

That is 68 cards, which is his عدد. New test `engine/tests/deck.test.ts` ("David's Dec 11 printing list")
asserts every one of those counts, so a later edit cannot drift from the printed deck.

## 2. Demas, the thief (الحرامي): the rule is new

**His words (first message):** "في آخر اللعبة بتاخد أرقام الشخص اللي قال GOG."
**His corrections:** the harsher reading, with a guess the caller may make or decline; and, last, the rule is
cancelled in a two-player game and in every game against the bot.

**Before:** the caller was forced to guess and a wrong guess gave the holder the lowest score of the round. That
was my own invention on Nov 29, because his spec of that day left the thief rule to me.

**The rule, three or four players** (`thiefRule: "swapWithGuess"`, the default):

1. The round closes on the last final turn. If Demas is in a hand and that player is not the caller, the phase is
   `THIEF_GUESS`: nothing is revealed, no score is recorded, and only the caller may act.
2. The caller chooses: `GUESS_THIEF {suspect}` for any other player, or `PASS_THIEF`. The guess is optional, but
   the caller has to answer one way or the other; he cannot guess himself.
3. Right guess: the scores stay exactly as they are (`thiefApplied: false`).
4. Wrong guess or pass: the holder's and the caller's round scores trade (`thiefApplied: true`, `thiefPassed`
   records which of the two it was), so the caller pays the thief's cards and the thief takes the caller's.

**Cancelled in two-player games and in every game against the bot.** No question, no trade, and Demas is just a
normal 10-point card that stays in the 68-card deck. Two players are cancelled by the engine itself, whatever the
switch says; a game against the bot passes `thiefRule: "off"` (that is what the app's controller does, since every
game in the app is against the bot). With two players this also means the card is never a surprise: it simply
counts 10 like the other command cards.

**The edges, and how each is handled** (all covered by tests in `engine/tests/scoring.test.ts`):

- **The caller holds Demas himself:** no question and no trade; there is nobody else to guess and nothing to trade.
  His own 10-point card counts like any other.
- **Demas discarded, or still in the pack:** no question, no trade. Only a card in a hand at round end counts.
- **Two players:** the rule is off in all four positions of the card (with the other player, with the caller, in the
  pack, discarded), and it stays off whatever `thiefRule` is set to.
- **Against the bot:** `thiefRule: "off"` at three or four players: no question, no trade, all 68 cards still in play.
- **More than one GOG caller:** not possible. `CALL_READY` is once per round, so a round has exactly one caller and
  one target for the trade. If the printed rules ever allow a second caller, that needs a new decision.
- **Equal scores:** the trade changes nothing and is recorded as `thiefApplied: false`.
- **A wrong guess naming a third player** still trades with the real holder, not with the player he named.
- **Only the caller may guess or pass**; anyone else sending either gets an error.

**The other readings stay available as switches**, one word each:

```ts
createGame({ playerCount: 3, seed })                              // "swapWithGuess", the rule above (default)
createGame({ playerCount: 3, seed, thiefRule: "swap" })           // trade at once, no question
createGame({ playerCount: 3, seed, thiefRule: "adopt" })          // the holder takes the caller's numbers, no question
createGame({ playerCount: 3, seed, thiefRule: "off" })            // no thief rule at all (what the app uses vs the bot)
```

**One interpretation to confirm:** the trade is on the round scores of that round, which then flow into the
totals. Trading the running totals instead would rewrite the earlier rounds of the game, so I did not do that.

## 3. Paul, swap and see (بدّل وشوف): the power is new

**His words:** "تشوف كروتك كلها وتعيد ترتيبهم."

**Before:** look at another player's card, then take it into your hand or give it to a third player.

**Now:** the card shows you every card of your own (privately, only to you), then you may swap the
positions of any two of your own cards, or skip and keep the order. The app walks it in two taps.
Because slot position carries no points in GOG, the reorder is bookkeeping only; the real value of the
card is seeing your whole hand. If position is meant to matter somewhere, tell me where and I will wire it.

## 4. Mark, take a round (كعب داير): one mode removed

**His words:** "تاخد لفة وتشوف كارت من كل لاعب."

**Before:** the player chose between one card from every player, or two of his own cards.

**Now:** one card from every player who still has cards, the player himself included. The "two of your
own" option is gone from the engine, the app and the tests.

## 5. What I kept, although his Dec 11 summary does not mention it

His summary is short, and it leaves out things his own Nov 29 spec asked for by name. Deleting a mechanic
he designed is hard to undo, so I kept all of these and I am flagging them instead:

- **Matching (طابِق):** at your turn you may reveal one of your cards; if it has the same rank as the top
  card in the middle, it goes away; if not, you take a penalty (default 10) and everyone sees the card.
- **Taking from the middle:** you may take the top card of the middle pile into one of your slots, face up to everybody.
- **The reshuffle:** when the pack runs out, the middle pile except its top card is shuffled back into the pack.
- **"It's up to you" (علي كيفك):** it copies a command that is already lying in the middle pile, not any of the ten.
- **The final turns:** after GOG is called, each other player gets exactly one last turn, in seat order.

If any of these is not in the printed rules, say which and it comes out.

## 6. The story behind each card (the QR idea)

**His words:** "كل كارت عليه QR تعمله سكان ويطلعلك قصة الشخصية ومعلومات أكتر عن الكارت."

- `content/cards.json` now carries a `story` field for every card: `{ "title": ..., "body": ... }`.
  The body is the character profile text that was already in the file (the same lines the "Know more"
  sheet shows), joined into one text. No new wording was invented.
- One card still has no story: **the scribes and the Pharisees**. The printed sheet has no profile text for
  them, so `story` is `null` there and the app will show "No more details yet". Send me a few lines for them
  and it goes in.
- Both `content/validate.test.mjs` and the new `engine/tests/content.test.ts` check that a story exists
  exactly where a profile exists, and that the two cannot drift apart.

**Still to wire in the app (not done in this build):**

1. A screen for a scanned card: it should show `story.title` + `story.body` (and the printed text and the art).
   The data is ready in the content file; nothing reads `story` yet.
2. A QR scanner entry point. `expo-camera` is not installed yet. The QR codes on the printed cards need a
   target: either the app reads the card id from the code, or the code points at a web page. That is a decision
   for David, and it depends on what the printed codes already contain - scanning one of his print files would
   settle it.
3. The "Know more" sheet could show `story.body` instead of the bullet list once he approves the wording.

## 7. Assumptions I made in this build

1. **Thief:** trade with an optional guess as the default (`swapWithGuess`); a right guess means no trade, a
   wrong guess or a pass means the trade. The other readings are the `swap` and `adopt` switches, and `off` cancels
   the rule. Two-player games are cancelled by the engine, and games against the bot pass `off`. Nothing happens if
   the caller holds Demas or the card is not in a hand, and the caller cannot guess himself.
2. **Thief timing:** the trade uses the round scores of that round, computed before it, penalties included, and
   is applied once. It is not a trade of the running totals.
3. **Ties after the thief rule** are re-computed on the final scores, so a thief can create a tie for the win.
4. **Paul's reorder** is one swap of two cards, not an arbitrary permutation, because that is what the app can
   show with two taps. A full permutation is a small change if he wants it.
5. **Paul's reveal** is private to the player and does not change what anyone else knows; the swap moves each
   card's known-by list with the card, as everywhere else in the engine.
6. **Paul on an empty hand** is illegal (nothing to look at) and can be skipped, like every other power.
7. **Mark includes the player himself** in "every player", which is how it already worked.
8. **Matching and taking from the middle stay**, with the same 10-point failed-match penalty.
9. **"It's up to you" stays limited** to a command that is already in the middle pile, as his Nov 29 spec said.
10. **Card values are unchanged:** every command card, Demas included, is worth 10 in hand; Jesus -1, Mary 0,
    Judas 30.
11. **The story text is his own profile text**, joined with blank lines, in English. Nothing was rewritten or
    translated.
12. **The app follows the engine** in the same build (instructions, logs, scoreboard lines, tests) so the repo
    is consistent; the QR/story screens are the only part deliberately left for the next round.
