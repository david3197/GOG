# GOG

لعبة كروت عربية (2–4 لاعبين) — Expo app + محرك قواعد TypeScript.

- `engine/` — محرك القواعد النقي (TypeScript، بدون اعتماديات وقت تشغيل، اختبارات vitest).
- `app/` — تطبيق Expo (React Native) يعمل على أندرويد و iOS والويب، بواجهة عربية RTL.
- `content/cards.json` — نصوص الكروت وقصص الشخصيات (68 كرت، 23 شخصية/حدث).
- `docs/` — نسخة الويب المبنية. GitHub Pages بينشر من هنا.
- `VISION.md` — ما يريده ديفيد من اللعبة على المدى الطويل (خطة الطريق).
- `RULES.md` — قواعد اللعبة كما كتبها ديفيد (عربي + إنجليزي).
- `RULES_DIFF.md` — كل تغيير في القواعد بين نسخة 3 ديسمبر و11 ديسمبر، والافتراضات.

## تشغيل الاختبارات

```bash
npm install
cd engine && npx vitest run        # 133 اختبار
cd ../app && npx jest              # 226 اختبار
```

## نسخة الويب

```bash
cd app && npx expo export --platform web
rm -rf ../docs && cp -r dist ../docs && touch ../docs/.nojekyll
```

`app.json` فيه `experiments.baseUrl = "/GOG/"`، أي أن الموقع لازم يكون على مسار `/GOG/` (اسم الريبو `GOG`).
لو الريبو اتسمّى حاجة تانية، غيّر `baseUrl` لنفس الاسم وأعد التصدير.

## GitHub Pages

Settings → Pages → Source: Deploy from a branch → Branch: `main`، Folder: `/docs`.
ملف `docs/.nojekyll` لازم يفضل موجود، وإلا GitHub بيخفي مجلد `_expo`.
