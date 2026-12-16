# Bot notes

Decisions and assumptions behind `src/bot/`. Nothing here changes a game rule: the bot only reads a
`PlayerView` and the legal actions the engine already offered, and every action it returns is one of those
elements.

## Fairness

- `chooseBotAction` takes `{ view, legalActions, level, rngState }`. There is no `GameState` parameter and no
  other input, so the decision is a pure function of what a human at that seat could see.
- Files under `src/bot/` import only `../types`, `../cards`, `../rng` and each other. `tests/bot.static.test.ts`
  reads the sources and fails on anything else, including `../engine`, `../legal`, `../scoring` and `../views`.
- `tests/bot.invariance.test.ts` swaps two cards the acting bot cannot see (a hidden opponent card with a draw
  pile card, or two hidden cards of different opponents) and checks that the view, the legal action list and the
  chosen decision are unchanged.
- The bot has its own PRNG state, threaded through `BotDecision.rngState`. It never reads or advances
  `GameState.rngState`.

## Information the bot uses

- A card counts as known when the view shows it (`{ hidden: false, card }`). That is exactly what the engine
  reveals: the viewer's own slots, cards taken from the discard pile (known to everyone), cards revealed by a
  failed match, cards revealed by a power, and every hand once the round is over.
- Opponents' first two cards are known to them but not to the bot, so the bot values them like any other
  hidden card. It does not peek at `knownBy`.
- `unseenPool(view)` is the 68-card deck minus every visible card: the draw pile plus every hidden slot. The
  THIEF is exact (one copy in the deck), so "still unseen" is 0 or 1 copies, and the per-slot probability is
  `unseen copies / pool size`.

## Estimation

- `estimatedHandTotal(view, player)` is known values plus hidden slots at the pool average, with a rough
  variance of `hidden slots * pool variance` (independence approximation). `easy` uses a flat 8 per hidden
  card instead, as specified.
- `DRAW` is scored as the expectation over every unseen card of the best follow-up: keep it in the best slot,
  or discard it for its power (commands are valued at a flat power bonus, THIEF at 0).
- `TAKE_DISCARD` and `KEEP_DRAWN` are scored by the value they remove from the hand, so they compete directly
  with `DRAW`'s expectation.

## Gates and mistakes

- When a level's stated condition fails ("takes the top discard only if it beats the worst known card by
  >= 4", "keeps a drawn number only if it beats the worst known card by >= 3", "EXCHANGE only when giving away
  a known high card", ...), the action's score is lowered by 6 instead of being banned. It still loses to
  almost any alternative, but the action list stays usable and the choice stays total.
- `easy` never gambles a `MATCH` on a hidden slot, and hidden-slot matches are also removed from its random
  mistake pool. `medium` never gambles either; only `hard` may, and only when
  `p * gain > (1 - p) * (penalty + expected value of that slot)`.
- Easy and medium score every suspect equally when the THIEF is not visible. The evaluator is deterministic,
  so "uniform" means "the first legal suspect", not a random one. `hard` weights suspects by hidden slot count,
  and every level guesses a visible THIEF holder outright.

## Ending the round

- Termination guard (all levels): if `CALL_READY` is legal and `view.drawPileCount <= 8`, call it. This
  overrides the mistake roll. Without it a bot that keeps drawing could run the round into a reshuffle loop.
- Long-round pressure: `CALL_READY` gains `0.4` per discard pile card beyond 12, so a round cannot stall when
  every level declines to call.
- `hard` calls ready when a normal approximation gives `P(my final total < every rival's final total) >= 0.6`.
  The model gives each rival one more turn worth 5.5 points of improvement and adds a standard deviation of 3
  on top of their hand variance. Below that probability `CALL_READY` only wins when the margin is already
  large (about 8 points) or the round is long.
- `easy` calls at an estimated total <= 12; `medium` at <= 10 and only when no rival is estimated lower.
  These are the spec's numbers, unchanged.

## Power choices

- `SEE_OWN` / `PEEK_OTHER` / `SWAP_AND_SEE` are scored as information, higher for `hard`, with a bonus for
  targeting the leading rival.
- `WIPEOUT` is scored by the value it removes; `easy` needs a known card >= 8, `medium` a known card >= 4,
  `hard` accepts any card whose expected value is above 1.
- `GIVE_ONLY` is scored as the value it removes plus the value it adds to a rival, doubled when the rival is
  the leader. `medium` and `hard` only give a known card of at least 5.
- `MESS_UP` is scored as the knowledge the target loses (their first two slots are assumed known to them) minus
  the knowledge the bot loses (the slots it can see). It stays below `SKIP_COMMAND` unless that trade is
  positive, and `hard` adds a bonus for the leader.
- `TAKE_A_ROUND` picks the combination that reveals the most cards it cannot see, with a small bonus on hard for
  revealing the leading rival.
- `ITS_UP_TO_YOU` runs each copyable option through the same evaluator, so the best copy wins on merit.
- `GUESS_THIEF` names a player whose thief it can see, else (hard) the suspect with the most hidden cards,
  else a uniform guess: a wrong guess costs the bot its own score, so it never guesses for style.
- `PASS_THIEF` also lets the trade through, so it is scored as a trade: on hard the bot passes only when its own
  round looks at least 3 points worse than the best rival estimate. Easy and medium never pass on purpose (a random
  mistake roll can still pick it).
- `SWAP_AND_SEE` is valued by how many own cards it reveals; the reorder decision itself is scored below skipping
  (moving your own cards changes no points), so the bot always keeps its order. The old take/give scoring is gone
  (`medium`: by at least 3), give when it is worth at least 8.

## Pacing

`suggestedDelayMs` comes from the bot's own RNG: easy 700-1600, medium 500-1300, hard 400-1100 ms, and the
lowest 40% of that window when only one action is legal. It is UI pacing only and never affects the choice.

## Strength

Fixed seeds, 3 players, seats rotated so every level sits in every seat equally, 300 rounds per level
(`tests/bot.strength.test.ts`):

| level  | rounds | avg round score | round wins |
|--------|--------|-----------------|------------|
| easy   | 300    | 21.21           | 18.0%      |
| medium | 300    | 16.64           | 38.0%      |
| hard   | 300    | 14.12           | 50.0%      |

One hard bot against two easy bots (hard in every seat, 300 rounds): hard wins 61.7% of rounds, average round
score 13.53 against 21.10 for the easy bots. (Re-measured on Dec 11, 2026 after the Demas, St Paul and St Mark
rule changes; the original table was 20.62 / 16.43 / 14.23 and 61.7%.)

The test asserts `hard < medium - 1`, `medium < easy - 2`, the win-rate order, and a hard round-win share
above 50% against two easy bots. The 5.5 point rival improvement and the 0.6 probability gate were tuned by
simulation against these fixed seeds; the ordering held on four independent seed bases.

## What did not change

No game rule, no scoring rule, no existing signature. The only engine-side edits outside `src/bot/` are the
`RangeError` for an all-zero seed tuple (with the first-word fallback for a number seed), the splitmix-style
wording in the comments, two added exports in `src/index.ts`, one new test in `tests/setup.test.ts`, this file
and the README section.
