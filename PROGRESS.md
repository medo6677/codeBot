# 🤖 CodeBot AR — ملف التقدّم والتسليم (Handoff / Progress)

> **آخر تحديث:** 2026-12-22
> **الوكيل الحالي:** DeepSeek V4.1 Flash (OpenCode)
> **حالة المشروع:** 🟡 قيد التنفيذ — المراحل 1–6 مكتملة، المرحلة 7 (أصول WebAR) جارية

هذا الملف هو المرجع الرسمي لأي وكيل جديد يكمل العمل. حدّثه **بعد كل مرحلة** وقبل تسليم المهمة لأي وكيل آخر.

---

## 1) نظرة عامة على المشروع

- **الاسم:** CodeBot AR — لعبة تعليمية WebAR لتعليم أساسيات البرمجة للأطفال عبر توجيه روبوت ثلاثي الأبعاد.
- **الواجهة:** عربية بالكامل (RTL) — `Cairo` + `Tajawal` + أيقونات Lucide + Tailwind CDN + تنسيقات مخصصة في `css/style.css`.
- **التقنيات:** HTML5 / CSS3 / Vanilla JS (ES6 Modules) + A-Frame 1.5.0 + MindAR 1.2.5 + Web Audio API.
- **الأصول:** كل المجسمات تُبنى إجرائيًا (Procedural Primitives) والأصوات تُولّد عبر Web Audio — لا ملفات `.glb` أو `.mp3` خارجية.
- **المواصفة المرجعية:** `codebot_ar_master_vibe_coding_specification.md` (في جذر المشروع).
- **خطة المراحل المعتمدة:** `C:\Users\MoeFolder\.opencode\plan\codebot_ar_stages_plan.md`.

---

## 2) التشغيل السريع

> لا يوجد Python في بيئة التطوير؛ استخدم أي خادم ملفات ثابتة. المشروع **لا يعمل** بفتح `index.html` مباشرة (`file://`) لأن ES Modules + `fetch` لملف `.mind` يحتاجان HTTP.

```powershell
# خادم Node الثابت المرفق بأدوات الاختبار:
node "C:\Users\MoeFolder\AppData\Local\Temp\opencode\codebot-tools\server.js" "C:\Users\MoeFolder\OneDrive\Desktop\codeBot" 8123

# ثم افتح:
http://127.0.0.1:8123/
```

- **وضع AR** يتطلب سياقًا آمنًا (HTTPS أو `localhost`/`127.0.0.1`) وكاميرا وإذنًا من المستخدم وتوفر إنترنت لتحميل مكتبات CDN.
- عند تعذّر الكاميرا/الرفض/`arError` يرجع التطبيق تلقائيًا إلى **وضع المحاكاة 3D** مع Toast عربي واضح.
- **بطاقة الطباعة:** `assets/marker-print.png` (زر التحميل في الشريط العلوي) + ملف التتبع `assets/targets.mind`.
- **حالة الأصول:** ⏳ `assets/marker-print.png` و `assets/targets.mind` لم يُولّدا بعد (المرحلة 7 جارية).

---

## 3) جدول حالة المراحل

| # | المرحلة | الحالة | الملفات |
|---|---------|--------|---------|
| 1 | الهيكل الأساسي + `PROGRESS.md` | ✅ مكتملة | `index.html`, `css/style.css`, `js/*`, `PROGRESS.md` |
| 2 | بيانات المستويات | ✅ مكتملة | `js/levels.js` |
| 3 | محاكي ثلاثي الأبعاد (A-Frame) + العارض الإجرائي | ✅ مكتملة (تحتاج اختبار تفاعلي) | `js/app.js`, `index.html`, `css/style.css` |
| 4 | واجهة عربية RTL (HUD، لوحة الأوامر، قائمة البرنامج، النوافذ) | ✅ مكتملة | `index.html`, `css/style.css`, `js/app.js` |
| 5 | المفسّر ومحرك التنفيذ (REPEAT متداخل، التتبع، التصادم، الفوز) | ✅ مكتملة (تحتاج اختبار E2E شامل) | `js/interpreter.js`, `js/app.js` |
| 6 | الصوت + الحفظ + التلعيب (نجوم/فتح مستويات/كتم) | ✅ مكتملة (تحتاج اختبار E2E) | `js/audio.js`, `js/app.js` |
| 7 | WebAR (MindAR) + بطاقة الطباعة + `targets.mind` | 🟡 جارية | `assets/*`, `js/app.js` |
| 8 | الاختبار الشامل + `README.md` + تحديث `PROGRESS.md` النهائي | ⏳ متبقية | `README.md`, `PROGRESS.md` |

---

## 4) الملفات الحالية

| الملف | الحجم | الوصف |
|-------|-------|-------|
| `index.html` | ~17.8 KB | الهيكل الكامل: HUD عربي RTL، لوحة أوامر، قائمة البرنامج، نوافذ المستويات/الفوز، طبقة AR، مشهدان A-Frame (`#sim-scene` و `#ar-scene`)، استدعاءات CDN. |
| `css/style.css` | ~46 KB | ثيم زجاجي داكن Cyber-Educational، تنسيقات الكتل والألوان، توهّج التتبع النشط، حالات الفشل، نوافذ، Toasts، Confetti، استجابة للشاشات 1020/820/520px، احترام `prefers-reduced-motion`. |
| `js/levels.js` | ~7.6 KB | `GRID_SIZE`, `CELL`, `DIR`, `DIR_VECTORS`, `DIR_NAMES_AR`, `COMMANDS`, `LEVELS` (5 مستويات)، ودوال مساعدة (`getLevelById`, `countBatteries`, `worldX`, `worldZ`, `directionToRotationY`, `collisionReasonAr`, ...). |
| `js/interpreter.js` | ~14.5 KB | `MAX_STEPS=400`, `MAX_BLOCKS=60`, `MAX_REPEAT_DEPTH=4`، `countBlocks`, `flattenProgram`, `validateProgram`, `planCommand`, `applyCommand`, `computeStars`, `Interpreter` (AsyncGenerator/async loop + `abort()`). |
| `js/audio.js` | ~5.6 KB | `SoundEngine` — Web Audio API procedural SFX (`click`, `step`, `turn`, `jump`, `battery`, `collision`, `victory`, `error`) مع كتم. |
| `js/app.js` | ~65 KB | كل منطق التطبيق: مكوّن `orbit-camera`، مصنع العارض الإجرائي المشترك للمشهدين، إدارة البرنامج (REPEAT مفتوح/متداخل)، التنفيذ والـ callbacks، النجوم والتخزين، النوافذ والـ Toasts، تبديل الوضع والرجوع الآمن من AR. |
| `assets/marker-print.png` | — | ⏳ لم يُنشأ بعد. |
| `assets/targets.mind` | — | ⏳ لم يُنشأ بعد. |
| `README.md` | — | ⏳ لم يُكتب بعد (المرحلة 8). |
| `PROGRESS.md` | هذا الملف | سجل التسليم والتقدّم. |

---

## 5) قرارات معمارية مهمة (لا تكسرها عند التعديل)

### 5.1 الفصل بين المشهدين
- مشهدان مستقلان في DOM: `#sim-pane > a-scene#sim-scene` و `#ar-pane > a-scene#ar-scene` داخل `#scene-layer` بـ `dir="ltr"` (لعزل الإحداثيات عن RTL).
- `#ar-scene` يستخدم `mindar-image` مع `autoStart: false` — لا نبدأ الكاميرا إلا عند اختيار وضع AR.
- `createArenaRenderer({ sceneEl, rootEl })` في `js/app.js` يبني الساحة إجرائيًا لكل مشهد (أرضية، جدران، صخور، بطاريات، روبوت) ويعيد واجهة:
  `reset(level)`, `stopAnimations()`, `moveRobot(from,to,ms)`, `jumpRobot(from,to,ms)`, `rotateRobot(fromDir,toDir,ms)`, `bumpRobot(dir,ms)`, `collectBattery(x,z,ms)`.
- **ملاحظة مهمة:** دالة `prim(geometryName, geometryParams, material, extra)` تأخذ 4 وسائط:
  `geometry` يصبح `primitive: box; width: ...` (لا تستخدم واجهة الثلاثة وسائط القديمة؛ كانت سبب خطأ `Unknown geometry schema undefined`).
- كاميرا المحاكي: المكوّن `orbit-camera` مثبّت على `#sim-camera-rig` (وليس الكاميرا نفسها). لأن الـ rig كائن عادي (ليس كاميرا) نستخدم `Matrix4.lookAt(position, target, up)` بدل `Object3D.lookAt` حتى يتجه `-Z` نحو الهدف.

### 5.2 نظام الإحداثيات
- الشبكة `5×5`: `x` (عمود) من 0..4 و `z` (صف) من 0..4.
- التحويل إلى A-Frame: `X = x - 2`, `Z = z - 2`, مع `Y` للأعلى.
- الاتجاهات: `0=N(-Z)`, `1=E(+X)`, `2=S(+Z)`, `3=W(-X)`.
- دوران الروبوت: `rotation.y = directionToRotationY(dir)` (`-dir * PI/2`).

### 5.3 منطق الأوامر
- `FORWARD`: خطوة واحدة للأمام؛ التصادم مع جدار/صخرة/حد الساحة = فشل فوري.
- `RIGHT` / `LEFT`: دوران 90° في المكان.
- `JUMP`: يتحرك مربعين للأمام بقوس؛ الخلية الوسطى قد تكون فارغة أو صخرة (لا جدار أبدًا)؛ خلية الهبوط يجب أن تكون داخل الحدود وليست جدارًا ولا صخرة؛ البطارية تُجمع عند الهبوط فقط.
- `REPEAT 2..5`: حاوية تُكرّر الأوامر الداخلية؛ تداخل حتى 4 مستويات.
- **عدّ الكتل:** كل أمر = 1، وحاوية REPEAT = 1 + ما بداخلها (لا تُضرب في عدد التكرار).
- النجوم: 3 إذا `blocks <= par`، 2 إذا `blocks <= par + 2`، وإلا 1.
- عند التصادم: يتوقف التنفيذ فورًا، تبقى الكتلة المتسببة معلّمة `.is-failed`، وميض/ارتداد للروبوت، حلقة حمراء، صوت، Toast عربي.
- عند جمع كل البطاريات: يفوز فورًا حتى لو بقيت أوامر.
- عند انتهاء البرنامج دون جمع الكل: `onIncomplete` + Toast تحذيري.

### 5.4 الواجهة / إدارة البرنامج
- `state.program`: شجرة عُقد `{id, type}` أو `{id, type:'repeat', count:2..5, children:[]}`.
- `state.openRepeatIds`: مكدّس المجموعات المفتوحة؛ إضافة REPEAT جديد تفتحه فورًا وتضيف داخله الأوامر اللاحقة. زر «إنهاء التكرار» (`#close-repeat-btn`) يغلق الأعمق.
- `#repeat-mode-chip` يظهر عند وجود مجموعة مفتوحة مع وصف «داخل التكرار ×N (مستوى D)».
- النقر على أمر ذري في القائمة يحذفه، والنقر على رأس REPEAT يحذف المجموعة كاملة، وزر `×N` يبدّل العدد 2→3→4→5→2.
- أثناء التشغيل تُقفل كل عناصر التحرير ويصبح زر التشغيل «إيقاف وإعادة الضبط».
- عند الضغط على تشغيل وكانت هناك مجموعات مفتوحة تُغلق وتُنظّف المجموعات الفارغة، ثم `validateProgram`.

### 5.5 التخزين
- المفتاح: `localStorage['codebot_ar_progress']` بالبنية: `{ version: 1, maxUnlockedLevel: 1..5, stars: { [levelId]: 1..3 }, soundMuted: boolean }`.
- القراءة/الكتابة محاطتان بـ try/catch مع قيم افتراضية.
- الفوز يفتح المستوى التالي (`maxUnlockedLevel = max(.., levelId + 1)`) ويحتفظ بأعلى نجوم.

### 5.6 الأصوات
- `SoundEngine` في `js/audio.js`: يُنشئ `AudioContext` عند أول تفاعل (`sound.unlock()`)، وكل الدوال تعود مبكرًا إذا كان مكتومًا أو لا يوجد سياق.
- كتم الصوت محفوظ في `soundMuted` ويُحدّث أيقونة زر الكتم (`volume-2` / `volume-x`).

### 5.7 AR / الرجوع الآمن
- `enterArMode()` يتحقق من `window.isSecureContext` و `navigator.mediaDevices.getUserMedia`؛ إن غابا يظهر Toast ويبقى في المحاكاة.
- إخفاء `#sim-pane` وإظهار `#ar-pane`، إيقاف مشهد المحاكاة مؤقتًا، إظهار `#ar-overlay`، ثم `system.start()` مع مؤقّت مهلة `AR_START_TIMEOUT_MS = 15000`.
- أحداث `arReady` / `arError` على `#ar-scene` و `targetFound` / `targetLost` على `#ar-target` تحدّث نص الحالة والـ overlay.
- `fallbackToSim(message, icon)` يوقف الكاميرا والمسارات، يعيد `#sim-pane`، يستأنف مشهد المحاكاة، يعيد بناء الساحة ويظهر Toast.
- `stopArCamera()` يلفّ `system.stop()` بـ try/catch، يوقف أي مسارات/فيديو متبقية، ويُستدعى عند تبديل الوضع أو `pagehide` / `beforeunload`.
- **ملاحظة MindAR:** `system.stop()` قد يرمي خطأ إذا لم يبدأ الـ controller؛ لذلك الالتفاف ضروري. لا تُزل `uiLoading: no; uiScanning: no; uiError: no` بدون بديل.

### 5.8 واجهة الاختبار البرمجي
- `window.CodeBot` يعرّض للقراءة: `getState()` و `loadLevel(id)` — استخدمه في اختبارات Playwright.

---

## 6) سجل المراحل (Stage Log)

### المرحلة 1 — الهيكل الأساسي + `PROGRESS.md` ✅
- أُنشئت المجلدات `css/`, `js/`, `assets/`.
- `index.html`: RTL عربي، استدعاءات CDN بالترتيب الصحيح (Tailwind → CSS → A-Frame 1.5.0 → MindAR 1.2.5 → Lucide → module `app.js`).
- ملاحظة: `PROGRESS.md` أُنشئ لاحقًا بعد بدء التنفيذ الفعلي ويُحدّث الآن باستمرار.

### المرحلة 2 — بيانات المستويات ✅
| المستوى | العنوان | البداية | البطاريات | الحل المرجعي | par |
|---------|---------|---------|-----------|--------------|-----|
| 1 | الخطوات الأولى | (0,2) شمال | (3,2) | `[F,F,F]` | 3 |
| 2 | الانعطاف الذكي | (0,4) شمال | (2,2) | `[F,F,R,F,F]` | 5 |
| 3 | تخطي العقبات | (0,2) شمال | (1,2) صخرة، (3,2) بطارية | `[JUMP,F]` | 2 |
| 4 | قوة التكرار | (0,4) شمال | (0,3), (1,3), (1,4) | `[REPEAT 4 [F,R]]` | 3 |
| 5 | التحدي النهائي | (0,0) شمال | (2,0), (4,1), (1,3) | `[REPEAT 4 [F], R, F, JUMP, R, F, JUMP]` | 8 |

- صخور المستوى 5: `(4,2)` و `(2,3)` (للتصادم عند إساءة استخدام JUMP/المسار).
- تحقق: `levels.js` سليم نحويًا ومستورد بنجاح في المتصفح (لا أخطاء console).

### المرحلة 3 — المحاكي ثلاثي الأبعاد ✅ (يحتاج تحققًا بصريًا/تفاعليًا نهائيًا)
- `js/app.js`:
  - مكوّن `orbit-camera` (سحب بالماوس/اللمس للدوران، عجلة/قرص للتقريب، تدوير بإصبعين، حدود polar 0.3..1.28 و radius 6.4..17).
  - `createArenaRenderer`: أرضية 5×5 بلمسة رقعة شطرنج، جدران بارتفاعات وشرائط كهرمانية، صخور dodecahedron، بطاريات نيون بتوأم torus + نبض، روبوت بتفاصيل مميزة (قدمان، جسم أزرق، درع صدر، حقيبة خلفية، رأس، قناع/عيون مضيئة، أذنان كهرمانيتان، هوائي بمصباح، وسهم أرضي كهرماني للأمام).
  - حركات tween بـ `requestAnimationFrame`: `moveRobot` (خطي بسلاسة)، `jumpRobot` (قوس Y = sin(π·p)·0.95)، `rotateRobot` (أقصر مسار دوران)، `bumpRobot` (ارتداد + حلقة حمراء)، `collectBattery` (8 جزيئات + تضخّم ثم تلاشٍ للأعلى + إخفاء).
- **أخطاء أُصلحت أثناء الاختبار الأول:**
  1. `prim()` كان يُمرّرباراميترات الهندسة كـ material → خطأ `Unknown geometry schema undefined`. أُصلح بتوقيع 4 وسائط.
  2. `orbit-camera.tick()` كان يستخدم `object3D.lookAt` على rig عادي فيتجه `+Z` للهدف والكاميرا تنظر بعيدًا. أُصلح باستخدام `Matrix4.lookAt(pos, target, up)`.
- لقطة شاشة بمتصفح Edge headless (SwiftShader) أكدت ظهور الساحة والروبوت والبطارية (65 draw call، ~20k مثلث).
- **متبقٍ في هذه المرحلة:** ضبط حجم/تقريب الكاميرا قليلًا بعد اختبار الواجهة الكامل، واختبار السحب/التكبير يدويًا.

### المرحلة 4 — واجهة عربية RTL ✅ (تحتاج مراجعة بصرية نهائية)
- شريط علوي (شعار، منتقي المستوى، عدّاد البطاريات، مبدّل الوضع 3D/AR، تحميل البطاقة، كتم الصوت).
- بطاقة المهمة (وصف/تلميح/الحد الأمثل/شريحة المفهوم).
- مساحة العمل السفلية: لوحة الأوامر الخمسة + قائمة البرنامج + عدّاد الكتل + «مسح الكل» + «تشغيل/إيقاف».
- نوافذ: اختيار المستوى (مقفل/حالي/نجوم)، الفوز (نجوم + إحصائيات + Confetti + التالي/إعادة)، Toasts بأنواع success/error/warning/info.
- أيقونات Lucide تُحدّث بعد كل Render عبر `refreshIcons()`.

### المرحلة 5 — المفسّر ومحرك التنفيذ ✅ (تحتاج اختبار E2E شامل)
- `js/interpreter.js` تم بناؤه ومراجعته: التحقق من البرنامج (حدود الحجم/العمق/الحاوية الفارغة)، تفكيك REPEAT إلى خطة أوامر مع `ancestors`، حسابات التصادم والجمع والفوز والنجوم.
- `js/app.js` يربط الـ callbacks: `onStart`, `onHighlight`, `onState`, `onCollect`, `onCollision`, `onIncomplete`, `onWin`, `onInvalid`.
- التتبع الحي: `.is-active` على الكتلة الحالية وكل آبائها، `.is-failed` على الكتلة المتسببة في التصادم.
- **متبقٍ:** اختبار جميع المستويات والحالات (فوز 3/2/1 نجوم، تصادم، REPEAT متداخل، إيقاف، إعادة ضبط، عدم اكتمال).

### المرحلة 6 — الصوت + الحفظ + التلعيب ✅ (تحتاج اختبار E2E)
- `js/audio.js` مكتمل.
- `loadProgress` / `saveProgress` بـ `codebot_ar_progress`.
- فتح المستوى التالي، حفظ أعلى النجوم، كتم محفوظ.
- **متبقٍ:** التحقق الفعلي عبر Playwright.

### المرحلة 7 — WebAR (MindAR) + الأصول 🟡 جارية
- [x] كود MindAR مدمج في `index.html` و `js/app.js` (بدء/إيقاف/أحداث/رجوع آمن).
- [ ] توليد `assets/marker-print.png` (بطاقة عربية عالية التباين 1200×1600).
- [ ] تجميع `assets/targets.mind` من البطاقة.
- [ ] اختبار وضع AR (مع علم fake camera في Edge) + اختبار الرجوع عند غياب الكاميرا/الخطأ.
- **سجل العمل:** (يُحدّث فور إنجاز كل خطوة)

### المرحلة 8 — الاختبار الشامل + README ⏳
- [ ] اختبار E2E شامل عبر Playwright + Edge.
- [ ] كتابة `README.md` (تشغيل + بنية + بطاقة + جداول الربط الأكاديمي Web Design / AR).
- [ ] تحديث هذا الملف نهائيًا.

---

## 7) المخاطر / القيود المعروفة

- **لا يمكن اختبار تتبع الصورة الحقيقي** (Need physical camera pointing at printed card) داخل بيئة headless؛ الاختبار سيشمل: تشغيل الكاميرا الوهمية، `arReady`، ظهور الـ overlay، والرجوع الآمن عند الفشل. يجب على المستخدم تجربة التتبع بكاميرا حقيقية وبطاقة مطبوعة.
- **Tailwind CDN** يطبع تحذير «should not be used in production» — متوقع ومقبول حسب المواصفة (CDN).
- **A-Frame 1.5.0** يطبع تحذير `useLegacyLights deprecated` — من مكتبة A-Frame نفسها وليس من الكود.
- **الحلول المرجعية** في `levels.js` للمستويين 3 و5 تعتمد على JUMP؛ يجب التأكد أن الحلول لا تصطدم بصخور غير مقصودة عبر اختبار E2E.

---

## 8) الخطوة التالية فورًا (Next Move)

1. توليد البطاقة `assets/marker-print.png` عبر Playwright (HTML→PNG 1200×1600) ثم تجميع `assets/targets.mind` (محاولة: أداة MindAR الرسمية عبر Playwright، أو حزمة `mind-ar` npm OfflineCompiler؛ وإن تعذّر → بطاقة MindAR الرسمية + توثيق ذلك).
2. اختبار AR: وضع الكاميرا الوهمية + محاكاة فشل الكاميرا (بدون أذونات) للتأكد من الرجوع إلى المحاكي مع Toast.
3. كتابة اختبار Playwright شامل لكل المستويات (حلول مرجعية → 3 نجوم، حلول أطول → نجوم أقل، تصادم، REPEAT متداخل، إيقاف/إعادة، استمرارية localStorage، استجابة الشاشة).
4. إصلاح أي أخطاء تظهر، ثم `README.md` وتحديث `PROGRESS.md`.
