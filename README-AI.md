# GOG — a guide for an AI editor (Claude)

This file is written for an AI assistant that is asked to change this game. It explains what each part does, how the
parts talk to each other, and which rules you must not break. Read `RULES.md` first for the game itself, then this file.

The game is David's Christian version of the card game Skru: 2–4 players, 68 printed cards, four cards in hand, one
looked-at pair, action cards, and a "GOG" call that ends the round. The cards are printed art (JPGs of the real deck),
so the app draws the printed face instead of rebuilding the frame in code.

---

## 1. Layout

```
engine/                 pure TypeScript rules engine — no runtime dependencies
  src/                  engine.ts, cards.ts, commands.ts, legal.ts, views.ts, scoring.ts, rng.ts, types.ts, bot/
  tests/                vitest suite
  README.md             the engine API, with a worked game loop
  RULES_ASSUMPTIONS.md  every place the rules were ambiguous and what was chosen
  BOT_NOTES.md          how the three bot levels think
app/                    Expo (React Native) app: Android, iOS and web from one code base
  app/                  the screens (expo-router file routes)
  src/controller/       GameController interface, LocalGameController (offline + bots)
  src/online/           rooms: the host, the players' controller, the backends
  src/store/            zustand stores (game, settings, profile)
  src/ui/               every component on the table, plus the reveal popup and scoreboard
  src/content/          card art mapping and the card text helpers
  src/i18n/             ar.ts and en.ts (all user-facing text lives here)
  assets/               card faces (ar + en), card back, sound effects
  tests/                jest suite
content/cards.json      the 23 card designs: names, values, stories, verses, QR targets
docs/                   the built web app that GitHub Pages serves (generated — not in this zip)
```

`docs/` and `app/dist/` are build output. They are not in this package; section 8 says how to rebuild them.

## 2. Run it

```bash
npm install                 # workspaces: engine + app
cd engine && npx vitest run # rules engine tests
cd ../app && npx jest       # app tests (components, controllers, online)
cd ../app && npx tsc --noEmit
cd ../app && npx expo start # dev server; press w for web, a for Android
```

Node 20+ is required. The app has no test for the online relay that touches the network: `app/tests/online.test.ts`
drives `MemoryRoomBackend` instead, which implements the same interface in memory.

## 3. The engine (`engine/`)

Pure functions over an immutable `GameState`. It never throws, never mutates, and has no randomness except a seeded
xoshiro128** PRNG whose state is inside `GameState` — the same seed and the same actions always give the same game,
which is what makes the online host trustworthy and the tests reproducible.

```ts
createGame({ playerCount, seed, totalRounds?, failedMatchPenalty?, thiefRule? }) -> GameState
applyAction(state, playerId, action) -> { ok: true, state, events } | { ok: false, error }
getLegalActions(state, playerId) -> Action[]        // empty when it is not that player's move
getPlayerView(state, playerId) -> PlayerView        // cards that player may not see are { hidden: true }
eventsVisibleTo(events, playerId) -> GameEvent[]    // GameEvent.visibleTo is 'all' or a list of player ids
```

Rules the engine already enforces (do not re-implement them in the UI):

- the thief rule is **off with two players** (`thiefRule: 'off'`), as David decided on Dec 11, 2026;
- a failed GOG match costs `failedMatchPenalty` (10) points;
- hidden information is filtered in `getPlayerView`, so a client physically never receives another player's card.

`engine/README.md` has the full API and an example random-play loop. `engine/RULES_ASSUMPTIONS.md` lists every choice
made where David's rules were silent — read it before changing a rule, and update it when you change one.

## 4. The app (`app/`)

Expo 58, React Native 0.88, expo-router, zustand, TypeScript strict. Landscape. Arabic by default (RTL), English
available; every string is a key in `src/i18n/ar.ts` and `src/i18n/en.ts`, so a new string needs both files.

Screens (`app/app/`):

| file | what it is |
| --- | --- |
| `index.tsx` | home: private room, public room, play vs bots (bot level + count), profile, settings |
| `lobby.tsx` | `?mode=private` shows the code box, `?mode=public` lists open public rooms; creates rooms too |
| `room.tsx` | the waiting room: the five-digit code, who is in, the host's Start button |
| `game.tsx` | hosts `GameScreen` and hands it the controller from the store |
| `profile.tsx` | the 23 characters, unlocking as you meet them |
| `settings.tsx` | language, sounds, volume, bot level |

`src/store/game.ts` owns the running game so rotating the device does not lose it: `startGame(setup)` for a local game,
`startOnline(controller, setup, { leave })` for a room, `endGame()`.

`GameController` (`src/controller/types.ts`) is the whole surface the UI knows: `getView()`, `getLegalActions()`,
`submit(action)`, `subscribe(listener)`, `recentEvents()`. Two implementations: `LocalGameController` (engine + bots in
the same process) and `RemoteGameController` (online). The UI is written against the interface, so both work
unchanged. `getView()` and `getLegalActions()` must return the **same object** until the game changes, because the UI
reads them through `useSyncExternalStore`.

## 5. Online rooms (`app/src/online/`)

The design is host-authoritative: the host's device holds the only `GameState`, applies every action (after checking
it came from the seat that sent it) and publishes to each player a snapshot in **that player's own point of view**. A
player never receives a card it may not see, and a player never writes state — only its own actions.

| file | role |
| --- | --- |
| `types.ts` | `RoomBackend` interface, `RoomMeta`, `RoomSnapshot`, `GameSnapshot`, `RoomError` codes, room limits |
| `host.ts` | `GameHost`: owns the engine, applies incoming actions, publishes per-seat snapshots in order |
| `RemoteGameController.ts` | the player side: waits for the first snapshot, then follows it; sends actions |
| `rotate.ts` | turns seat numbers so the local player is always seat 0 in the UI |
| `session.ts` | `getBackend()` — the one place that picks the backend; `playerName()`, `roomErrorKey()` |
| `relayBackend.ts` | **the backend used in production**: a small public MQTT relay over WebSocket |
| `mqtt.ts` | a dependency-free MQTT 3.1.1 client (connect, subscribe with `+`/`#`, publish, keepalive, reconnect) |
| `firebaseBackend.ts` | an alternative backend on a Firebase Realtime Database (REST + anonymous auth) |
| `config.ts` | `RELAY_URL`, and the Firebase env vars that switch to Firebase when both are set |
| `memoryBackend.ts` | an in-memory backend used by the tests |

### The relay backend

`config.ts` defaults to `wss://broker.emqx.io:8084/mqtt`: a free public broker, no account, no server of ours, so the
static build on GitHub Pages can host rooms. **The public broker keeps no messages for later** (retained messages are
not delivered), so the host re-announces its room every 2.5 s; that announcement is what makes the room findable and
what hands the room to somebody who arrives late. Joining therefore takes a second or two, by design.

Topics, all under `gog2/`:

```
r/<room>/meta          RoomMeta                     host writes
r/<room>/players       { uid: RoomPlayer }          host writes (the host is the only writer)
r/<room>/join          { uid, name }                anyone who wants in
r/<room>/jr/<uid>      { ok, meta } | { error }     the host's answer to that uid
r/<room>/leave         { uid }                      a guest leaving before the start
r/<room>/sync          { uid }                      "I just subscribed, send the current picture"
r/<room>/act/<uid>     { n, action }                that player's action, the host reads them
r/<room>/state/<uid>   GameSnapshot for that uid    host writes
c/<code>               roomId of a private room     host re-announces
pub/<room>             { meta, count } of a waiting public room, host re-announces
```

Two things to keep if you touch this file:

- **the host is the only writer of `meta` and `players`** — that is what keeps the player list from racing when two
  people join at the same moment;
- **anything that must survive a reload is re-announced**, because nothing is stored on the broker.

Limits worth knowing: the relay is public, so rooms are protected by a random room id, not by authentication; anyone
who knows a room id and speaks MQTT could read that room's traffic. If privacy matters more than zero setup, switch to
Firebase: set `EXPO_PUBLIC_FIREBASE_API_KEY` and `EXPO_PUBLIC_FIREBASE_DB_URL`, enable Anonymous sign-in, publish
`app/database.rules.json`, and `session.ts` will use `firebaseBackend.ts` with no other change. The Firebase rules there
make `state/<uid>` readable only by that uid.

A guest that closes the tab without leaving stays in the waiting list (there is no presence timeout yet).

## 6. Content and assets

`content/cards.json` is a list of 23 designs. Each entry has `contentKey`, `copies` (how many of it are in the 68-card
deck), `kind`, `value`, `command` (or null), the printed title and printed text in both languages, `story` (the "know
more" sheet), `info`, `qrPresent` and `pages`. The engine's `cards.ts` builds the deck from it, and the app reads the
same file for the character profile and the card text. If you add or rename a design, update `app/src/content/cardArt.ts`
too — it maps `contentKey` to a static `require()` of the printed face (Metro cannot resolve a dynamic path).

`app/assets/` holds the printed faces (`faces-ar/`, `faces-en/`, 24 files each, 440 px wide), `back.jpg` and 12 `.wav`
sound effects (`sfx/`, generated by `app/tools/makeSfx.py`). These **are** included in this package.

## 7. Rules the UI must keep

- Arabic RTL by default; numbers stay Western digits; the game text is David's own wording.
- Cards always tilted, never straight; the tap itself acts (no extra choice menu).
- A card that is looked at flips back when the look ends; the deck's reveal is 3 seconds.
- The action fires when the card is **discarded**, not when it is taken into hand.
- The end-of-round call is "جاهز أقابله", not "Skru".

## 8. Build and deploy

```bash
cd app
npx expo export --platform web          # -> app/dist
rm -rf ../docs && cp -r dist ../docs
touch ../docs/.nojekyll                 # without it GitHub hides the _expo folder
```

`app/app.json` has `experiments.baseUrl = "/GOG/"`, so the site must be served from `/GOG/` (the repo is named `GOG`).
GitHub Pages publishes `main` → `/docs`. The Android APK in the repo is a small WebView shell that loads the live URL,
so a new web build shows up in the installed app without a new APK.

## 9. Where to be careful

- Do not add runtime dependencies to `engine/`; it must stay pure and deterministic, and it has to run inside React
  Native and Node.
- Never send a raw `GameState` to a client. Everything the client sees goes through `getPlayerView` / `rotateView`.
- Keep the seat rotation symmetric: `rotateAction` on the way in, `unrotateAction` on the way out, or players act on the
  wrong seat.
- The online layer has no test that touches the network. If you change `relayBackend.ts` or `mqtt.ts`, run the app
  against a real broker with two browser windows and confirm a private room, a public room and one played move.
- Known gaps: no presence timeout for guests who vanish; the relay is a public broker; the app has no in-app store
  publishing (David has not decided on Play/App Store yet).
