# قواعد لعبة GOG

النص كما أرسله ديفيد في 16 ديسمبر 2026. النسخة الإنجليزية تحت العربي.

## طريقة اللعب

هدف اللعبة: إنك تخلّص على الكروت اللي قيمتها عالية في كل راوند. ولما تحس إن مجموعك قليل ومش محتاج تكمل، تقدر تعلن "GOG". الراوند بيكمل لحد ما كل اللعيبة الباقيين يعملوا آخر حركة ويكشفوا كروتهم. أقل مجموع هو اللي يكسب الراوند.

التجهيز: كل لاعب بيبدأ بأربعة كروت، وبيبصّ على اتنين بس منهم في أول اللعبة، ومش مسموح تغيّر مكان أي كرت بعد ما تبص عليه. لما بتسحب الكارت ممكن تبدله مع كروتك أو تحطه في النص، ولو عليه أكشن ممكن تفعّل الأكشن بتاعه. كروت اللعبة 68 كرت، متقسّمين كروت أرقام عادية وكروت خاصة وكروت أكشن. كل كارت عليه QR تعمله سكان ويطلعلك قصة الشخصية ومعلومات أكتر عن الكارت.

### كروت الأكشن

- خد وهات — زكّا العشّار: تبدل أي كارت مع حد تاني.
- الحرامي — ديماس اللص التائب: في آخر اللعبة بتاخد أرقام الشخص اللي قال GOG.
- خد بس — القديس متّى الإنجيلي: بتخلص من كارت معاك وتديه لأي حد.
- كعب داير — القديس مرقس الإنجيلي: بتاخد لفة وتشوف كارت من كل لاعب.
- بصرة — القديسة مريم المجدلية: تتخلّص من أسوأ كروتك.
- Swap and See — القديس بولس الرسول: تشوف كروتك كلها وتعيد ترتيبهم.
- بص في ورقة غيرك — القديس توما الرسول.
- بص في ورقتك — القديس بطرس الرسول.
- علي كيفك — آدم وحوّا: تختار أي كارت أكشن تفعله.
- لخبط كروت غيرك — الكتبة والفريسيين.

لازم تسحب كرت الأكشن من مجموعة الكروت عشان تفعّله. ولو ظهر لك كارت أكشن وهو مقلوب، لازم تتخلص منه أول ما تقدر لأن درجته عالية.

### الكروت الخاصة

- كرت -1 — السيد المسيح: من أحسن الكروت.
- كرت 0 — العدرا مريم: درجته زيرو.
- كرت 30 — يهوذا الإسخريوطي: أعلى عقاب في اللعبة.

ملاحظة (نفس اليوم): قال ديفيد إن العلبة فيها 68 كرت في المجموع، وصورة تقسيم الكروت لسه جاية.

---

# Rules of GOG (English)

David's own text of 16 December 2026, translated faithfully.

## How to play

The goal: get rid of the cards with high values every round. When you feel your total is low and you do not need to keep going, you may call "GOG". The round carries on until every other player has taken their last move and revealed their cards. The lowest total wins the round.

Setup: every player starts with four cards, and looks at only two of them at the start of the game, and you are not allowed to change the position of any card after you have looked at it. When you draw a card you may swap it with one of your cards or put it in the middle, and if it carries an action you may activate that action. The game has 68 cards, split into plain number cards, special cards and action cards. Every card carries a QR code that you scan to get the character's story and more information about the card.

### Action cards

- Take and give (خد وهات) — Zacchaeus the tax collector: swap any card with another player.
- The thief (الحرامي) — Demas the penitent thief: at the end of the game you take the numbers of the player who called GOG.
- Give only (خد بس) — Saint Matthew the Evangelist: get rid of a card of yours and give it to anyone.
- Take a round (كعب داير) — Saint Mark the Evangelist: take a turn and see one card from every player.
- A peek (بصرة) — Saint Mary Magdalene: get rid of your worst card.
- Swap and See — Saint Paul the Apostle: see all your cards and reorder them.
- Look at someone else's card (بص في ورقة غيرك) — Saint Thomas the Apostle.
- Look at your card (بص في ورقتك) — Saint Peter the Apostle.
- As you like (علي كيفك) — Adam and Eve: you choose any action card to perform.
- Mess up other people's cards (لخبط كروت غيرك) — the scribes and the Pharisees.

You must draw the action card from the deck in order to activate it. And if an action card comes to you face down, you must get rid of it as soon as you can, because its value is high.

### Special cards

- Card -1 — our Lord Jesus Christ: one of the best cards.
- Card 0 — the Virgin Mary: its value is zero.
- Card 30 — Judas Iscariot: the highest penalty in the game.

Note (same day): David said the box holds 68 cards in total, and the card-breakdown image is still to come.

---

## ملاحظات تنفيذية (مش من نص ديفيد)

الحاجات دي قرارات اتاخدت وقت التنفيذ، ومكتوبة بالتفصيل في `RULES_DIFF.md` و`engine/RULES_ASSUMPTIONS.md`:

- **الحرامي بيتلغى لما يبقى فيه لاعبين بس** (قرار ديفيد، 11 ديسمبر 2026): كارت الحرامي بيرجع كارت 10 عادي.
- **الماتش الغلط عليه 10 نقط** (`failedMatchPenalty` في المحرك).
- **الغرف أونلاين**: اللعبة اللي بتتلعب في روم بتتولد بـ3 راوندات افتراضيًا، وصاحب الغرفة أول كرسي، والباقي بترتيب دخولهم.
- **العدد**: العلبة 68 كرت متوزعين على 23 تصميم في `content/cards.json` (`copies` لكل تصميم).
