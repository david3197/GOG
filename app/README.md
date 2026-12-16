# GOG app (Phase A + C1)

Expo + TypeScript app that plays GOG offline against 1 to 3 bots. Placeholder art, Arabic and English,
portrait and landscape.

## Commands

From `gog/` (the workspace root):


## Phase C1

- Know more: tap the small "i" on a face-up card (yours, the discard top, the drawn card) for its printed text and details.
- Characters: Home > Characters shows the 23 characters; a character unlocks the first time you open Know more for it.
- If you lose a game after opening at least one card, the game-over sheet shows a short message.
- Card texts come straight from `gog/content/cards.json` (validate with `node gog/content/validate.test.mjs`).
- Private reveal highlights now expire exactly 3 seconds after they appear (`src/ui/useReveals.ts`).
