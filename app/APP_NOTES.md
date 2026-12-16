# App notes: assumptions (Phase A)

1. **Engine wiring.** `gog-engine` is a workspace dependency. The engine has no build step in the app: Metro
   (`metro.config.js`), Jest (`moduleNameMapper`) and TypeScript (`paths`) all resolve `gog-engine` to
   `../engine/src/index.ts`. The engine's `package.json` and sources are untouched. No export was added.
2. **Bot RNG.** `seedToRngState` is not exported by the engine, so the controller derives each bot seat's own
   `rngState` from the game seed with a small mixer (`botRngState`). Seats never share state with each other or the game.
3. **Seed.** A fresh random integer per game (offline only, as the engine README allows).
4. **Human is seat 0**, bots are seats 1..n. Bot names are "Bot n".
5. **Bot pacing.** One timer at a time, with the decision's `suggestedDelayMs`. The decision is computed when the
   timer is scheduled, applied when it fires; `dispose()` cancels it. Leaving the game via Home disposes the controller.
6. **Known cards stay face up.** The engine keeps a card known to the viewer after a peek, so it stays face up.
   A private reveal (peek, see own, take a round, initial peek) also gets a yellow ring and a line in the info
   panel for 3 seconds (`REVEAL_MS`). The first two cards of round 1 are known from the start (no event exists for the first deal).
7. **TAKE_A_ROUND one_each.** The engine lists at most 64 combinations, which hides some slots with 4 players.
   `completeTakeARound` rebuilds the full list from public hand sizes; the engine accepts any valid combination.
   Picks can be tapped in any order.
8. **Round-over sheet** is the only way to continue (Next round). The last round goes straight to game over (engine rule).
9. **Card titles.** English title is the contentKey (as requested). Arabic titles are my placeholder translations
   of the Bible figures and events (`src/content/cardContent.ts`); replace freely. Event log names cards by decoding
   the engine's documented card id format (`n<value>_<copy>`, `c_<COMMAND>_<copy>`); a test checks the table against the deck.
10. **Layout.** The card width is the largest value from 88 down to 44 px for which the whole layout is valid
    (no overlaps, inside the safe area, 4 cards per hand fit without overlap). Hands with more than 4 cards fan
    (overlap). Left/right hands are rotated 90 degrees. The table ellipse and the sheet are not part of the overlap
    check: the ellipse is a background and a sheet covers other areas on purpose. The sheet is a bottom sheet in
    portrait and covers the side column in landscape. On a screen too small for 44 px cards the 44 px layout is used anyway.
11. **RTL** only changes text direction (`writingDirection`); the table never mirrors and `I18nManager` is not touched.
12. **Dev toast.** Engine error strings only show when `__DEV__` is true.
13. **Settings.** Language (default Arabic) and last bot level persist in AsyncStorage. The number of bots is not persisted.
    Sound is a disabled placeholder. Versions in About are constants (`engineInfo.ts`); a test compares the engine version.
14. **Drawn card.** The human's drawn card shows large in the drawn spot; during a bot's draw the spot shows a card back.
15. **Not verified on a device or simulator.** Verified: type check, web and Android bundling, Jest. Visual look
    and touch feel were not run on hardware.
16. **TypeScript 6** is what `npx expo install typescript` pinned. The engine's own `tsc` build prints a rootDir
    notice under TS 6 in isolation; the engine tests (vitest) and the app type check are unaffected.

## Phase C1 assumptions

17. **Reveal bug.** `useReveals` (src/ui/useReveals.ts) gives every reveal its own timer, so it expires exactly
    `REVEAL_MS` after it was added. Timers are cleared only on unmount. `useGameUi` uses the hook.
18. **Content source.** `gog/content/cards.json` is imported directly (`src/content/cardTexts.ts`, relative path,
    `resolveJsonModule` on in tsconfig). No copy exists. A test compares the keys with the engine deck and the
    returned texts with the file. `displayText(s)` returns its input unchanged; nothing in the JSON is edited.
19. **Titles.** Arabic placeholder titles stay for titles. In Arabic the printed texts stay English, with a small
    notice (`info.englishNotice`).
20. **Know more.** A small "i" button (18 px, hitSlop 8) in the top-right corner of every face-up card of seat 0, the
    top of the discard pile and the drawn card. Card backs and opponent seats never get one. The sheet uses
    `layout.sheet` (bottom in portrait, side in landscape). Opening it only sets UI state: no engine call.
    The command name in the sheet is the app's translated command label; the one-line explanation is
    `cmdinfo.<COMMAND>` in both dictionaries (my wording, from RULES_ASSUMPTIONS). The printed command name is in
    cards.json but the sheet shows the translated label.
21. **Art.** Placeholder box "Art coming soon" until real art exists.
22. **Profile.** `useProfile` (zustand, AsyncStorage key `gog.profile.unlocked`) stores contentKeys. Unknown keys and
    garbage in storage are ignored. The profile screen (`app/profile.tsx`, Home button "Characters") shows 23 tiles and
    "n / 23". An unlocked tile opens the same info view full-screen; a locked tile shows a card back with "?" and a hint
    line on tap. It scrolls, so it works in both orientations. `useProfile.load()` runs when the screen opens; an
    unlock during a game does not need the load first (earlier unlocks are merged on load).
23. **Lose message.** The contentKeys opened per game are kept in `GameScreen` state and reset when the controller
    changes (Play again). `shouldShowLoseMessage` (src/ui/loseMessage.ts): GAME_OVER, human (seat 0) not in
    `view.winners` and at least one card opened. A tie for the win counts as a win. Texts: `lose.learned`.
24. **Dependencies.** `@testing-library/react-native` added as a dev dependency (v14, its calls are async). It was already
    pulled in by expo-router.
25. **Not checked visually.** No screenshot or device run; layout of the i button, sheet and profile grid is verified by
    type check, unit tests and bundling only.

## Phase D: the Dec 11 rules

26. **Demas.** Every game in this app is against the bot, so the controller creates the game with
    `thiefRule: 'off'`: no guess, no trade, Demas is a normal 10-point card. The engine still carries the whole
    rule (guess or pass, trade on a wrong guess or a pass) for three- and four-player online games. Where it runs:
    the round closes on the last final turn, then the caller either names the holder or passes: right,
    the scores stay; wrong or passed, the two round scores trade. The UI has a `thief` mode again: tap a seat to
    guess (through the same selection layer as every other command) or press the Pass button, which is always
    offered next to the seats. `Scoreboard` prints one line per round from `thiefHolder`, `thiefSuspect`,
    `thiefPassed` and `thiefApplied`.
27. **St Paul.** `SWAP_AND_SEE` now shows the player their own cards (the private `COMMAND_SWAP_AND_SEE` event feeds
    the usual 3-second reveal ring) and then asks for two own cards to swap. A command that needs no tap at all
    gets a "Do it" button (`action.confirm`), because the selection layer only submits when a tap completes an action.
28. **St Mark.** One card from every player; the mode buttons and their two dictionary keys are gone.
29. **Stories.** `content/cards.json` now has a `story` field per card. Nothing reads it yet: the QR/story screen and
    the scanner are still to build (see RULES_DIFF.md, section 6).
30. **Not checked visually.** Same as before: type check and Jest only, no device run for the new instruction texts.
