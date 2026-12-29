# GOG

لعبة كروت عربية (2–4 لاعبين) — Expo app + محرك قواعد TypeScript.

- `engine/` — محرك القواعد النقي (TypeScript، بدون اعتماديات وقت تشغيل، اختبارات vitest).
- `app/` — تطبيق Expo (React Native) يعمل على أندرويد و iOS والويب، بواجهة عربية RTL.
- `content/cards.json` — نصوص الكروت وقصص الشخصيات (68 كرت، 23 شخصية/حدث).
- `docs/` — نسخة الويب المبنية. GitHub Pages بينشر من هنا.
- `README-AI.md` — دليل بالإنجليزي لأي مساعد ذكي (Claude) هيعدّل اللعبة: كل جزء بيعمل إيه، والغرف أونلاين، وإيه اللي لازم يتحافظ عليه.
- `VISION.md` — ما يريده ديفيد من اللعبة على المدى الطويل (خطة الطريق).
- `RULES.md` — قواعد اللعبة كما كتبها ديفيد (عربي + إنجليزي).
- `RULES_DIFF.md` — كل تغيير في القواعد بين نسخة 3 ديسمبر و11 ديسمبر، والافتراضات.

## تشغيل الاختبارات

```bash
npm install
cd engine && npx vitest run        # محرك القواعد
cd ../app && npx jest              # التطبيق: 292 اختبار في 21 ملف
cd ../app && npx tsc --noEmit      # فحص الأنواع
```

ملحوظة: `app/tests/knowmore.test.ts` بيفشل حاليًا قبل تشغيل أي اختبار جوه الملف، بسبب mock بتاع مكتبة الحركة (reanimated) مش بيوفّر `Easing.out`. مش عيب في كود اللعبة.

## الغرف أونلاين

الغرف الخاصة (بكود 5 أرقام) والعامة شغالة على relay عام مجاني (MQTT over WebSocket على `broker.emqx.io`) — من غير أي حساب ولا سيرفر بتاعنا، عشان الموقع static على GitHub Pages.

- صاحب الغرفة (host) هو اللي شايل حالة اللعبة، وبيبعت لكل لاعب ورقـه هو بس — يعني محدش بيوصله كرت مش من حقه.
- البروكر العام مابيحفظش رسائل، فصاحب الغرفة بيعيد إعلان غرفته كل 2.5 ثانية؛ عشان كده الدخول بياخد ثانية أو اتنين.
- التفاصيل الكاملة (الـtopics والملفات) في `README-AI.md` قسم 5.
- لو عايز خصوصية كاملة بدل الـrelay العام: حط `EXPO_PUBLIC_FIREBASE_API_KEY` و`EXPO_PUBLIC_FIREBASE_DB_URL`، فعّل Anonymous sign-in، وانشر `app/database.rules.json` — الكود هيحوّل لـFirebase لوحده.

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
