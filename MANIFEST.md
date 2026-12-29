# MANIFEST — what is in this package

GOG, the current source (the build with online rooms, live at https://david3197.github.io/GOG/).
209 files, 5.3 MB unpacked. Everything needed to read, change, test and rebuild the game.

## Documents

| file | what it is |
| --- | --- |
| `README.md` | short Arabic overview: layout, how to run, how the web build is deployed |
| `README-AI.md` | **read this first if you are editing the code**: every part, the controller contract, the online rooms and their topics, what must not break |
| `RULES.md` | the rules as David wrote them (Arabic + English), plus a short section of implementation decisions |
| `RULES_DIFF.md` | every rule change between the Dec 3 and Dec 11 rule sets, and the assumptions made |
| `RULE_AUDIT.md` | the audit of the engine against David's rules, point by point |
| `VISION.md` | David's long-term vision for the game (roadmap, not implemented) |
| `NOTES.md` | the working notes of the original build |

## Code

| path | files | what it is |
| --- | --- | --- |
| `engine/` | 41 | the pure TypeScript rules engine: `src/` (engine, cards, commands, legal moves, views, scoring, seeded rng, bot), `tests/` (vitest), `README.md` (API + example game loop), `RULES_ASSUMPTIONS.md`, `BOT_NOTES.md` |
| `app/app/` | 7 | the screens (expo-router): home, lobby, room, game, profile, settings, layout |
| `app/src/` | 45 | controllers (`controller/`), the online layer (`online/`), zustand stores (`store/`), UI (`ui/`), card art and text (`content/`), translations (`i18n/`), theme, audio |
| `app/tests/` | 21 | jest suite: engine integration, controllers, online rooms, layout, motion, i18n |
| `content/` | 2 | `cards.json` — the 23 card designs the 68-card deck is built from |
| `app/assets/` | 49 jpg + 12 wav | the printed card faces in Arabic and English (24 each, 440 px wide), the card back, and the sound effects |
| `app/tools/makeSfx.py` | 1 | the script that generated the sound effects |

Config kept on purpose: `app/app.json` (Expo config, `baseUrl: /GOG/`), `app/database.rules.json` (the Firebase rules of
the alternative online backend), `app/babel.config.js`, `app/metro.config.js`, `app/jest.config.js`, `app/jest.setup.js`,
`app/tsconfig.json`, `package.json`, `package-lock.json`, `engine/package.json`, `engine/package-lock.json`.

## Left out on purpose

| left out | why | where it comes from |
| --- | --- | --- |
| `node_modules/` (root and `engine/`) | dependencies, not source | `npm install` at the repo root (npm workspaces) |
| `app/dist/` | build output | `cd app && npx expo export --platform web` |
| `docs/` | the published build that GitHub Pages serves, plus `GOG-1.0.apk` | the same export, copied to `docs/`, committed to the repo |
| `.git/` | history | the repo `david3197/GOG` on GitHub |

No media was left out: the card faces and the sound effects are all in `app/assets/`.

## Running it

```bash
npm install
cd engine && npx vitest run
cd ../app && npx jest
cd ../app && npx tsc --noEmit
cd ../app && npx expo start        # w for web, a for Android
```

Known: `app/tests/knowmore.test.ts` fails before running, because the test mock of the animation library has no
`Easing.out`. That is a test-mock problem, not a game bug.
