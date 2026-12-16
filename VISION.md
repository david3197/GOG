# VISION — what GOG is meant to be

David's product vision, as he described it on 16 December 2026. This is the roadmap the work is
measured against; the engine and the app in this repo are the first part of it.

> Note on wording: the handoff of 16 December carried the vision in English, not David's own
> Arabic sentences. The text below is a faithful English record of what he described. When his
> own Arabic wording arrives it goes in beside this one, and the two stay side by side.

## 1. The product

- **Mobile only, touch.** No desktop product and no web version as a product. One codebase for
  Android and iPhone: React Native with Expo, the same stack the app in this repo already uses.
  The web export stays a test surface for us; it is never the thing people play.
- The point of the whole game: **people meet Christ and the Christian figures.** He does not
  expect every player to read every card. One or two cards are enough to plant curiosity.

## 2. Opening

An animated St Paul logo, slow and calm, before the game. David is sending the logo separately.

## 3. Menu

- Play alone against a bot, with three levels: hard, medium, easy.
- Play online: join a public room someone else has made.
- Create a private room for friends.

## 4. The table

- The table is round.
- Its theme changes with the season. The design language is Coptic Orthodox ornament, in modern
  colours taken from the cards.
- **Tapping the table freezes the whole game for everyone for 20 seconds** and shows a short
  explanation of the current theme: which feast or fast it is, why the church keeps it, and what it
  teaches. His example: in the Nativity fast the theme is the Virgin holding the child, and the 20
  seconds explain the fast and the idea of a virgin giving birth.

## 5. The cards

- Every card has a **know more** that opens the character, the miracle or the event behind it.
- Every character a player discovers **unlocks in a profile**, and in the profile the player can
  watch a short video of that character telling its own story.
- New characters are added over time, as updates.

## 6. Tone

- His example of the tone: when someone loses, but had tapped **know more** on a card, the message
  is that you may lose in the world, but you come one step closer to Jesus by knowing him more.
- The words said at the end of a round instead of "Screw" are **جاهز أقابله** — "on the basis that
  my cards are few and I am ready to meet him".

## 7. Names

- The game being copied in structure is the card game **Screw**. David's Christian version is
  **GOG, Grace of God**.
- He wants a different name, one that speaks of play or of the relationship with God. Four were
  suggested; the one recommended to him is **جاهز أقابله / Ready to Meet Him**. Nothing is decided.

## 8. Audio

David will prepare hymn audio files in a specific way. The audio layer stays open until then; do
not invent music.

## 9. Open decisions (held until David answers)

- **The final name**, and whether the word said at the end of a round changes with it.
- **The bot's name**: it must not be called المسيح — a bot that takes points off you under that
  name will upset people in a game for all ages. المرشد or المعلم are the suggestions.
- **Mobile only**: the web build is a test surface, never the deliverable.

## 10. What exists today

- `engine/` — the pure rules engine (TypeScript, no runtime dependencies, deterministic, tested).
- `app/` — the Expo app: offline games against 1–3 bots, Arabic and English, the printed card
  faces from David's Canva decks, a round table in the deck's purple on a black and yellow ground.
- `content/cards.json` — the 68-card deck's content: printed text, stories, and the copy count of
  each of the 23 designs.
- `docs/` — the web build, kept for testing only.

## 11. Next phase (recorded 16 December 2026, not started)

These two are agreed in direction and written here so they can be picked up cold. They are not in
tonight's build.

### 11.1 Seasonal themes from the Coptic calendar

The table's theme should change by itself with the season, in a fast or a feast, without anyone
editing the app.

- Source of truth: the Coptic calendar (the church's own lectionary/katameros). The app needs a
  small calendar table: the seasons (Nativity fast, Great Lent, Pascha, Pentecost, the Apostles'
  fast, Dormition fast, the weekly cycle) with their start and end dates for a given year, plus the
  major feasts that interrupt a fast.
- Each season maps to one theme: a short title, the explanation shown during the 20-second freeze
  (which feast or fast it is, why the church keeps it, what it teaches) and the palette/ornament set
  the table uses.
- Resolve "what season is it now" on the device at app open, so the app works offline; refresh the
  table when the app is updated.
- Coptic dates move relative to the Gregorian calendar, so the table is generated per year rather
  than computed from a formula on the fly. A test should pin a few known dates (Nativity fast
  beginning, Easter/Pascha, the Apostles' fast) for two or three years.

### 11.2 Daily challenge

One card a day, and a full character with its video after a week.

- One design is chosen per calendar day, the same for everyone (derive it from the date so it needs
  no server).
- The player gets that card in a short challenge, and its story is unlocked for the day.
- Seven consecutive days unlock one full character together with its video.
- Needs: a local record of the days played (streak), the unlock path into the profile, and the video
  assets per character, which do not exist yet.
