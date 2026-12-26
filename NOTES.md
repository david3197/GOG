# NOTES

## Section 1: hands face down, peeks flip back (done)
- `knownBy` stays as engine memory. A new transient `GameState.reveals` (+ `revealSeq`) records looks; `applyAction` clears it at the start of every action, so a look is valid only for the action that granted it.
- `getPlayerView` returns every slot hidden during play (all hands are revealed only at ROUND_OVER / GAME_OVER) and adds `reveals: {seq, player, slot, card, source}[]` for the viewer only.
- `getBotView` is the old behaviour (memory face up, only what that bot has seen). Bots (`LocalGameController`, bot tests, `botRunner`) use it, so they are no weaker.
- Reveal sources: INITIAL_PEEK (deal), SEE_OWN, PEEK_OTHER, TAKE_A_ROUND, SWAP_AND_SEE, MATCH_FAILED (every viewer).
- Round 1 emits no INITIAL_PEEK event (createGame returns only state), so the Start screen (`round.tsx`) is now fed by the view's INITIAL_PEEK reveals and keeps the cards until Start is pressed.
- `Seat.tsx` renders `CardBack` unless the slot has an active timed reveal (then `Card`, through `Flip`). The big centre pop-up still shows the card.
- `engine/tests/views.test.ts` changed on purpose: it used to assert that own start cards, peeked cards, swap-and-see cards and a taken discard are face up in the hand view. It now asserts they are hidden in the hand and given as reveals (or remembered in `getBotView`).
- `REVEAL_MS` stays 3000 (an existing test pins it).

## Findings that change the brief (sections 2, 3, 10)
- 7, 8, 9, 10 are plain number cards in `content/cards.json`: their printed text is a QR prompt, not an effect. "Look at your own card" is St Peter (SEE_OWN) and "look at another's card" is St Thomas (PEEK_OTHER); both already fire on discard, not on pick-up. Per 10.3 the card text wins, so no new effects were added to number cards.
- Zacchaeus's text has no "look"; none was added.

## Section 5: card movement (done in code, not yet seen on a screen)
- One curve for every move: `EASE = Easing.bezier(0.22, 0.61, 0.36, 1)` (`app/src/ui/Motion.tsx`; falls back to `Easing.out(Easing.cubic)` where the test mock has no bezier). No `withSpring` is left in Motion, HandCard or the flight layer; no `Easing.linear`.
- Timing (`motionConfig.ts`): 280 ms next to the start, growing 0.5 ms per px to 500 ms across the table; flip 260 ms. This replaces my earlier slower values (THROW_MS 900, LONG 1250) because 5.5 of the brief asks for 260 to 500 ms; change `MOVE_NEAR_MS` / `MOVE_FAR_MS` in one place to slow everything down.
- `AnimatedRect` (hands, piles, drawn spot) animates left/top/width/height with the same curve; the duration comes from the distance moved.
- `Flyer`: translate plus the seat's resting tilt only (r0 to r1); no scale, no scaleX squash, no flip mid-flight. A card that must change face lands, then turns over in place with `rotateY` (two faces, `backfaceVisibility: hidden`).
- `Flip` (hand slots turning face up or down) is now a rotateY turn: edge-on, change face, turn back.
- `HandCard`: drag rotation (dx / 18) removed; drop/return use the same eased timing. The small lift while a card is held is kept as press feedback.
- The "ZoomOverlay" uses the same eased timing instead of a spring.
- Not done: 5.6 screenshots or a screen recording on the web export (no device or browser in this environment).

## Section 3: command cards (audit only, no new effects)
- `RULE_AUDIT.md` at the repo root. Every command card WORKS; tests `C1` to `C10` plus the number cards in `engine/tests/ruleAudit.test.ts` prove: taking the card into the hand does nothing, discarding fires it once, the look is a temporary reveal, skipping leaves the board unchanged.
- No effects were added to the 7, 8, 9 or 10 (plain numbers, their text is a QR prompt) and no look was added to Zacchaeus or St Matthew (their text has none). Card text wins (10.3).

## Section 4: sound
- The set is 12 sounds in `app/assets/sfx/`: draw, place, flip, take, exchange, command, success, error, call, round, win, lose. 130 to 350 ms, mono 44.1 kHz 16-bit, matched to the same RMS (about -19 dBFS), peaks under 0.65, no clipping.
- All 12 are generated from scratch by `app/tools/makeSfx.py` (noise bursts and sine partials, seeded, so the files are reproducible). Source: this project. Licence: CC0 1.0, no third-party material.
- The earlier `throw.wav` (cut from a video of another game) was removed because it cannot be shipped. `match.wav` and `fail.wav` in the repo are no longer referenced and can be deleted.
- `src/audio/sounds.ts` (names, files, `playGain`), `src/audio/player.ts` (preload once, 3 players per sound so a sound overlaps itself, `play()` respects the settings).
- Timing: flights play their sound when the card lands (`delay + ms`), flips 60 ms later; `FxLayer` plays call, command looks, round, win/lose, match success (after the throw lands) and error from events.
- Settings: `soundOn` and `volume` (default on, 0.8) saved in `store/settings.ts` (`gog.soundOn`, `gog.volume`); the settings screen has a switch and a slider (own component, no new dependency).

## Section 6: a call of GOG
- `CallBanner.tsx` (text in `callText.ts`): a flash when it happens, then a banner across the table naming the caller (or "You called GOG!") with the final turns left (`finalTurnQueue.length`), or "Scoring now". The caller's seat label gets a persistent GOG badge for the rest of the round. Distinct `call` sound. Arabic and English.

## Section 7: running totals
- `buildRoundSummary` in `Scoreboard.tsx`: cumulative total (primary), this round as +N, leader (lowest cumulative total, ties share it), round winner (from `RoundResult.winners`). Lower is better: the rules say the lowest total wins, and the engine's `winners` use the lowest total.

## Section 9: reading the drawn card
- Tapping the drawn card (or the draw pile once a card is drawn) opens `DrawnReader.tsx`: the card grows from where it lies to the middle (one eased move), a shade catches every touch, and two buttons are offered: swap with one of my cards, or discard. Either one shrinks the card back into place first; discard is sent 320 ms later, swap leaves your cards tappable. Sizes in `readerLayout.ts` (landscape: card left, buttons right; portrait: buttons under the card).
- Reveal pop-ups and the start peek are larger (72% and 66% of the screen height). Hand and pile cards are unchanged.

## Round 3 changes (after playing)
- **Players:** 3 to 6 bots (4 to 7 players). Engine accepts 2 to 7 (`engine.ts`, types); the home screen offers 3, 4, 5, 6 bots (default 3); `LocalGameController` and the layout (`ARRANGE` table in `layout/index.ts`: 1 to 6 opponents on the left, top and right) handle them. With more than four players the opponents' cards are drawn smaller (80%, 70%, 62%) so everybody fits. Tests: `engine/tests/players.test.ts`, controller games against 3, 4, 5 and 6 bots, layout tests.
- **7, 8, 9, 10 now do something** (rule confirmed by playing, so it overrides the 10.3 "card text wins" note above): when discarded, the 7 and 8 open SEE_OWN and the 9 and 10 open PEEK_OTHER (`engine.ts` `discardCommand`). Taking one into the hand does nothing; skipping changes nothing; the look is a temporary reveal; bots use the same legal actions. Engine tests updated: the scoring tests used a discarded 10 as a "harmless" card and now use a 6.
- **No explanations on the table:** the match banner, the GOG flash and banner (`CallBanner`, `callText`, their test), the error toast and the command text are gone. The sound says what happened. What stays: the small GOG badge on the caller's name, the flip of your own cards when you look, and the few control buttons (GOG, skip, confirm).
- **Sound re-tuned to measurements of the reference recording:** card sounds are soft taps of about 20 ms with their energy near 1.4 kHz (centroids of the set: 960 to 1420 Hz); the call is the rising D4 G4 C5 horn (about 600 ms), the round end the long E5, match success G4 to C5. Still synthesized by `tools/makeSfx.py`, so still CC0: the reference's own audio cannot be shipped.

## Round 4: card size and pace (measured on the reference recording, 1280x590)
- Reference sizes: hand cards 74x116 px (cut by the screen edge to 94 visible), middle cards (piles, drawn) 96x151, so the middle cards are 1.3 times the hand cards. Gap between hand cards about 20% of the card width.
- Piles and the drawn card are now 1.3 times a hand card (`PILE_SCALE` in `layout/index.ts`), the same as the reference.
- Hand cards on a 4-player table are about 1.5 times bigger (relative to the screen height) than the reference's, so they were not reduced. With 5 to 7 players the opponents' cards are smaller than the reference's; the reference's cut-off at the screen edge is not reproduced.
- Pace: card flights took 600 to 850 ms in the reference with a pause of 0.5 to 1 s before the next step, and a turn took about 5 s. `MOVE_NEAR_MS` 450, `MOVE_FAR_MS` 800, `FLIP_MS` 360 (`motionConfig.ts`), bot actions wait twice as long (`LocalGameController` default `delayScale` 2).

## Round 5: rooms, "Bot", bigger discard
- **Naming:** the opponents are called "Bot 1", "Bot 2"… (English and Arabic); the home buttons say "Play with Bot". Minimum 2 bots, maximum 6 (home chips 2 to 6, default 2).
- **The card on the floor (discard pile)** is now the biggest card on the table (1.55 times a hand card; the other middle cards 1.3). It can be taken: at the start of your turn tap the discard card, then tap the card of yours it replaces (all four glow). The old top card stays visible until the new one has landed and turned over, so the thrown card covers it as in the reference.
- **Pace slower again:** flights 600 to 1000 ms (`MOVE_NEAR_MS`, `MOVE_FAR_MS`), flip 450 ms, bots wait 3 times their own delay (`delayScale` 3).
- **Rooms (online), `app/src/online/`:**
  - Home has three choices: Private room, Public room, Play with Bot.
  - Public room: create one (2 to 7 players) or pick one from the list of open rooms (refreshes every 3 s) and join. Private room: create one, which gets a 5-digit code shown in the waiting room, or join by typing the code (wrong code is refused; private rooms are never listed).
  - A room of 2 plays normally but without the thief (`GameHost` sets `thiefRule: 'off'` for 2 players).
  - Architecture: the host's device runs the engine (`GameHost`), checks that every action comes from the seat that sent it (the engine refuses actions of the wrong seat) and publishes to each player a snapshot of their own point of view (`rotateView`: the local player is seat 0). Players only write their action. `RemoteGameController` implements the same `GameController` as the bot game, so the game screen is unchanged.
  - Service: a Firebase Realtime Database over REST with anonymous sign-in (`firebaseBackend.ts`, no new dependency; polling, because React Native has no EventSource). Setup: create a Firebase project, enable Anonymous sign-in, publish `app/database.rules.json` as the rules (a player can only read their own `state/{uid}`, so nobody can read another player's cards), and set `EXPO_PUBLIC_FIREBASE_API_KEY` and `EXPO_PUBLIC_FIREBASE_DB_URL`. Without them the room screens say that online rooms are not set up.
  - Tested: seat rotation round trips; room rules (code, listing, full, started, host only); whole 2, 3 and 4 player games through the host on an in-memory backend where nobody ever sees a hidden card; the Firebase backend against a fake REST server. NOT tested against a real Firebase project (none available here) or on two devices.
  - Known limits: if the host closes the app the game stops (host-authoritative); a player who loses connection cannot rejoin the game; a rule set can be tightened further with a Cloud Function if you want the server, not a phone, to be the referee.

## Round 6 (after playing)
- **An eye, not the card:** when somebody looks at a card (see your card, peek at another, take a round) every player sees an eye on the card that was looked at for a few seconds (`extractReveals`, source `eye`, from the public COMMAND_RESOLVED event), never the card itself. Only the player who looks gets the card, as before. Online rooms use the same events, rotated.
- **See your card = two of your own cards** (St Peter, and the 7 and 8): the engine offers pairs (`slot`, `slot2`; a single slot is still accepted, and a lone card when only one is left), the UI takes two taps in any order, both cards are temporary reveals. Assumption from "you must be able to see two of yours": if you meant a different card, change `enumerateResolveActions` in `commands.ts`.
- **Take a round** (one card of each player) was rebuilt as a list of up to 4^7 combinations for 7 players and froze the screen; the selection paths and the completed list are now cached (about 20 ms a tap with 7 players, was 340 ms).
- **GOG rules:** nobody (human or bot) may call GOG until every player has played 3 turns of the round (`minTurnsBeforeCall`, default 3); a caller who does not have the lowest score has that round's score doubled (not doubled when tied for lowest or when the score is 0 or negative).
- **Table interaction:** at the start of your turn your cards, the discard card and the draw pile all glow. Tap the draw pile: the card is drawn and shows normally; then tap the discard pile to throw it, or one of your cards to swap with it. Tap the discard card: it means "take it", then tap the card of yours it replaces. Tap one of your cards: throw it as a match. The two-button reader was removed.
- **Bigger middle cards:** discard 2.0 times a hand card, pile and drawn card 1.7 times (`DISCARD_SCALE`, `PILE_SCALE`). Hand cards are now about the size of the reference's (66x92 on a 915x412 screen with 4 players).
- **Swaps leave empty places:** when cards fly (exchange, keep, take from the discard, give), the places in the hands they leave and reach are empty until the cards have landed (`slotHold.ts`, used by `FlyLayer` and `Seat`).
