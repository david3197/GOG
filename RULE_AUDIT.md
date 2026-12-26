# RULE_AUDIT

Source of truth: the printed text of each card in `content/cards.json`, and the rules text supplied with the project. Verdicts: WORKS, PARTIAL, MISSING, WRONG.

| # | Card (copies) | Printed effect | Verdict | Where it lives | What changed |
|---|---|---|---|---|---|
| C1 | St Peter, See your card (x4) | See two of your own cards (changed: was one; confirmed by playing) | WORKS (changed) | `engine/src/commands.ts` `resolveCommand` case SEE_OWN; fires from `engine.ts` `doDiscardDrawn` | Look is now a temporary reveal (`reveals`, source SEE_OWN); test `C1` in `tests/ruleAudit.test.ts` |
| C2 | St Thomas, Peek at other's card (x4) | See one card of another player | WORKS | `commands.ts` case PEEK_OTHER | Temporary reveal (PEEK_OTHER); test `C2` |
| C3 | St Mark, Take a round (x2) | Look at one card of each player | WORKS | `commands.ts` case TAKE_A_ROUND | Temporary reveals (one per pick); test `C3` |
| C4 | St Paul, Swap & See (x1) | See all your cards and put them back in any order | WORKS | `commands.ts` case SWAP_AND_SEE + `resolveSwapDecision` | Temporary reveal of all own slots; test `C4` |
| C5 | Zacchaeus, Exchange a card (x4) | Exchange any card of yours with another player's | WORKS | `commands.ts` case EXCHANGE | No look (the text has none); test `C5` |
| C6 | St Matthew, Give only (x1) | Leave (give away) a card of yours to another player | WORKS | `commands.ts` case GIVE_ONLY | No look; test `C6` |
| C7 | St Mary Magdalene, Wipeout one card (x2) | Discard your worst card | WORKS | `commands.ts` case WIPEOUT | No look; test `C7` |
| C8 | Scribes and Pharisees, Mess up another's cards (x1) | Mess up one player's cards | WORKS | `commands.ts` case MESS_UP (shuffles the target hand, forgets what was known about it) | test `C8` |
| C9 | Adam and Eve, It's up to you (x1) | Choose which action card to play | WORKS | `commands.ts` case ITS_UP_TO_YOU (copies a command card from the discard pile) | Copied looks give the same temporary reveal; test `C9` |
| C10 | Demas, The Thief (x1) | At the end, turn the game in your favour (take the caller's numbers) | WORKS | `engine.ts` end-of-round THIEF_GUESS, `GUESS_THIEF`, `PASS_THIEF`, scoring in `scoring.ts` | Not a discard-time command (`doDiscardDrawn` excludes it); discard opens no pending command (test `C10`); the guess flow is covered by `tests/scoring.test.ts` |
| C11 | Jesus Christ (x1) | -1 point | WORKS | `cards.ts` value -1, `scoring.ts` | none |
| C12 | Blessed Virgin Mary (x2) | 0 points | WORKS | `cards.ts` value 0 | none |
| C13 | Judas Iscariot (x4) | 30 points | WORKS | `cards.ts` value 30 | none |
| C14 | Numbers 1 to 10 (x4 each) | Points equal to the number. 7 and 8: look at one of your own cards; 9 and 10: look at one card of another player (confirmed by playing; the printed text of these four is only a QR prompt). 1 to 6: nothing | WORKS (changed) | `engine.ts` `discardCommand` opens SEE_OWN for 7 and 8 and PEEK_OTHER for 9 and 10, only when the card is discarded | Was MISSING: the four cards did nothing. Tests `number cards: 7 and 8 look at your own card...` |

| C15 | Calling GOG | Only after every player has played 3 turns of the round | WORKS (new) | `legal.ts` `callAllowed`, `engine.ts` `doCallReady`, config `minTurnsBeforeCall` (default 3) | Bots and humans alike; tests in `engine/tests/callRules.test.ts` |
| C16 | A wrong call | A caller who does not have the lowest score has this round's score doubled (positive scores only; a tie for the lowest is not doubled) | WORKS (new) | `scoring.ts` `finalizeRound`, `RoundResult.callerDoubled` | Tests in `callRules.test.ts` and `scoring.test.ts` |

Rules across all commands (sections 1, 3, 10 of the brief):
- A command fires only when the drawn card is **discarded** (`doDiscardDrawn`), never when it is kept or taken (tested per card: "does nothing when it is taken into the hand").
- It fires exactly once (a second resolve is rejected) and skipping leaves hands and piles unchanged (tested per card).
- Hands are face down during play; every look is a temporary reveal that the next action clears.
- Lower total is better: the rules say the player with the lowest total score wins the round, and the engine's `winners` are the lowest cumulative total.
