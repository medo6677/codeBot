# 🤖 CodeBot AR — ملف التقدّم والتسليم (Handoff / Progress)

> **آخر تحديث:** 2026-12-22
> **الوكيل المُنفِّذ:** DeepSeek V4.1 Flash (OpenCode)
> **حالة المشروع:** ✅ **مكتمل** — المراحل 1–8 مكتملة، بالإضافة إلى امتداد «المرحلة 7-ب»: تحويل تجربة الموبايل إلى **AR-first** مع خادم HTTPS محلي لتشغيل الكاميرا على الهاتف.

هذا الملف هو المرجع الرسمي لأي وكيل جديد يكمل العمل أو يصونه. حدّثه بعد أي مرحلة أو تغيير جوهري.

---

## 1) نظرة عامة على المشروع

- **الاسم:** CodeBot AR — لعبة تعليمية WebAR + محاكي 3D لتعليم أساسيات البرمجة للأطفال عبر توجيه روبوت ثلاثي الأبعاد.
- **الواجهة:** عربية بالكامل (RTL) — `Cairo` + `Tajawal` + أيقونات Lucide + Tailwind CDN + تنسيقات مخصصة في `css/style.css`.
- **التقنيات:** HTML5 / CSS3 / Vanilla JS (ES6 Modules) + A-Frame 1.5.0 + MindAR 1.2.5 + Web Audio API.
- **الأصول:** كل المجسمات تُبنى إجرائيًا (Procedural Primitives) والأصوات تُولَّد عبر Web Audio — لا ملفات `.glb` أو `.mp3` خارجية.
- **المواصفة المرجعية:** `codebot_ar_master_vibe_coding_specification.md` (في جذر المشروع).
- **خطة المراحل الأصلية:** `C:\Users\MoeFolder\.opencode\plan\codebot_ar_stages_plan.md`.
- **المستجد من المستخدم (آخر الطلبات):** المستخدم يستخدم **الموبايل** ورفض أن تكون تجربة الهاتف مجرد محاكي افتراضي؛ يريد أن **يشعر أن اللعبة حقيقية**: كاميرا الهاتف تصوّر غرفته/مكتبه، والساحة والروبوت يظهران فوق البطاقة المطبوعة، ويتجوّل بالهاتف حول البطاقة لرؤيتها من كل زاوية. هذا ما نفّذته المرحلة 7-ب.

---

## 2) التشغيل السريع

> المشروع **لا يعمل** بفتح `index.html` عبر `file://` (ES Modules + `fetch` لملف `.mind` يحتاجان HTTP). استخدم الخادم المرفق.

```powershell
# داخل مجلد المشروع — بدون أي تبعيات (Node.js 16+)
node server.js
# أو على Windows: انقر نقرًا مزدوجًا على start-server.bat
```

| الرابط | الاستخدام |
|--------|-----------|
| `http://localhost:8080/` | الكمبيوتر (المحاكي 3D؛ ووضع AR إن توفرت كاميرا ويب) |
| `https://192.168.1.8:8443/` (يُطبع تلقائيًا حسب IP الفعلي) | **الموبايل — الواقع المعزز الحقيقي بالكاميرا** (HTTPS إلزامي للكاميرا) |
| `http://192.168.1.8:8080/` | الموبايل بدون كاميرا (المحاكي 3D، مع شرح HTTPS) |
| `https://<IP>:8443/?sim=1` | تخطي شاشة الترحيب AR والدخول للمحاكي مباشرة |

- **الشهادة:** `certs/dev-cert.pem` + `certs/dev-key.pem` (شهادة تطوير موقّعة ذاتيًا، SANs: `localhost`, `127.0.0.1`, `192.168.1.8`، صالحة حتى 2027-12-22). الهاتف يعرض تحذيرًا مرة واحدة → Advanced → Proceed.
- **المنافذ:** قابلة للتغيير عبر `PORT` و `HTTPS_PORT`.
- **حماية الخادم:** `server.js` و `certs/` غير قابلين للتنزيل عبر الشبكة (404)، مع حماية من اختراق المسار (`../`)، و`Cache-Control: no-store`.
- **كلمة مرور/مفتاح:** المفتاح خاص ومحلي فقط — لا تستخدم هذه الشهادة في الإنتاج.
- **بيئة الاختبار:** كانت تعمل خوادم اختبار قديمة على 8123 و 8080/8443 (نسخة `server.js` الحالية تعمل على 8080/8443). للتشغيل من جديد استخدم `node server.js` من جذر المشروع.

---

## 3) جدول حالة المراحل

| # | المرحلة | الحالة | الملفات |
|---|---------|--------|---------|
| 1 | الهيكل الأساسي + `PROGRESS.md` | ✅ مكتملة | `index.html`, `css/style.css`, `js/*`, `PROGRESS.md` |
| 2 | بيانات المستويات | ✅ مكتملة | `js/levels.js` |
| 3 | محاكي ثلاثي الأبعاد (A-Frame) + العارض الإجرائي | ✅ مكتملة ومُختبرة | `js/app.js`, `index.html`, `css/style.css` |
| 4 | واجهة عربية RTL (HUD، لوحة الأوامر، قائمة البرنامج، النوافذ) | ✅ مكتملة ومُختبرة | `index.html`, `css/style.css`, `js/app.js` |
| 5 | المفسّر ومحرك التنفيذ (REPEAT متداخل، التتبع، التصادم، الفوز) | ✅ مكتملة ومُختبرة (E2E) | `js/interpreter.js`, `js/app.js` |
| 6 | الصوت + الحفظ + التلعيب (نجوم/فتح مستويات/كتم) | ✅ مكتملة ومُختبرة (E2E) | `js/audio.js`, `js/app.js` |
| 7 | WebAR (MindAR) + بطاقة الطباعة + `targets.mind` | ✅ مكتملة ومُختبرة بتتبّع حقيقي | `assets/*`, `index.html`, `js/app.js`, `css/style.css` |
| **7-ب** | **امتداد المستخدم: تجربة موبايل AR-first + خادم HTTPS محلي** | ✅ مكتملة ومُختبرة | `index.html`, `css/style.css`, `js/app.js`, `server.js`, `start-server.bat`, `certs/*` |
| 8 | الاختبار الشامل + `README.md` + تحديث `PROGRESS.md` النهائي | ✅ مكتملة | `README.md`, `PROGRESS.md` |
| **9** | **الواقع المعزز على الترابيزة بدون بطاقة (WebXR hit-test + ظل شفاف + وضع «ترابيزتي» + إصلاح viewport الموبايل)** | ✅ مكتملة ومُختبرة | `index.html`, `css/style.css`, `js/app.js`, `PROGRESS.md` |

---

## 4) الملفات الحالية

| الملف | الحجم | الوصف |
|-------|-------|-------|
| `index.html` | ~22.3 KB | الهيكل الكامل: مشهدا A-Frame (`#sim-scene` و `#ar-scene`)، طبقة `#scene-layer` بـ `dir="ltr"`، طبقة `#ar-overlay`، شاشة الترحيب `#ar-intro` (للموبايل)، شريط علوي، مساحة عمل، نوافذ المستويات/الفوز، Toasts، أيقونة موقع SVG مدمجة (بدون 404). |
| `css/style.css` | ~55.8 KB | الثيم الزجاجي الداكن Cyber-Educational، تنسيقات AR (فيديو ملء الشاشة، شاشة الترحيب، حالات `is-tracking`، شفافية `.is-ar-mode`)، استجابة 1020/820/520/370/ارتفاع قصير، `prefers-reduced-motion`. |
| `js/levels.js` | ~7.6 KB | `GRID_SIZE`, `CELL_SIZE`, `CENTER`, `CELL`, `DIR`, `DIR_VECTORS`, `DIR_NAMES_AR`, `COMMANDS`, `LEVELS` (5 مستويات)، `cloneGrid`, `getLevelById`, `getBatteryCells`, `countBatteries`, `cellAt`, `worldX`, `worldZ`, `directionToRotationY`, `collisionReasonAr`. |
| `js/interpreter.js` | ~14.5 KB | `MAX_STEPS=400`, `MAX_BLOCKS=60`, `MAX_REPEAT_DEPTH=4`، `countBlocks`, `flattenProgram`, `validateProgram`, `planCommand`, `applyCommand`, `computeStars`, `Interpreter` (AsyncGenerator/async + `abort()`). |
| `js/audio.js` | ~5.6 KB | `SoundEngine` — Web Audio API إجرائي: `unlock, setMuted, click, step, turn, jump, battery, collision, victory, error` مع كتم. |
| `js/app.js` | ~69.1 KB | كل منطق التطبيق: `orbit-camera`، `createArenaRenderer`، إدارة البرنامج وREPEAT، التنفيذ والتتبّع، النجوم والتخزين، النوافذ والـ Toasts، تبديل الوضع، تدفّق AR-first للموبايل، أحداث MindAR، `window.CodeBot`. |
| `assets/marker-print.png` | 786,500 B | بطاقة الطباعة العربية 1200×1600 (عنوان «كود بوت AR»، روبوت، أزرار الأوامر، تعليمات). |
| `assets/targets.mind` | 954,370 B | ملف تتبع MindAR المضغوط من البطاقة نفسها (تم التحقق من التتبّع الفعلي). |
| `server.js` | ~6.9 KB | خادم محلي بدون تبعيات: HTTP 8080 + HTTPS 8443، MIME لـ `.mind`، حجب `server.js` و `certs/`، حماية مسار، طباعة روابط الشبكة. |
| `start-server.bat` | 151 B | تشغيل سريع للخادم على Windows. |
| `certs/dev-cert.pem` / `certs/dev-key.pem` | 1,199 / 1,704 B | شهادة ومفتاح تطوير محلي (SANs: localhost، 127.0.0.1، 192.168.1.8). |
| `README.md` | ~33.5 KB | دليل التشغيل الكامل (كمبيوتر + موبايل HTTPS)، اللعب، المعمارية، جداول الربط الأكاديمي (Web Design / AR / الأهداف التعليمية)، الاختبار، استكشاف الأخطاء. |
| `PROGRESS.md` | هذا الملف | سجل التسليم والتقدّم. |

---

## 5) قرارات معمارية مهمة (لا تكسرها عند التعديل)

### 5.1 الفصل بين المشهدين
- مشهدان مستقلان في DOM: `#sim-pane > a-scene#sim-scene` و `#ar-pane > a-scene#ar-scene` داخل `#scene-layer` بـ `dir="ltr"` (عزل الإحداثيات عن RTL).
- `#ar-scene` يستخدم `mindar-image` مع `autoStart: false` — لا نبدأ الكاميرا إلا عند اختيار وضع AR (أو زر شاشة الترحيب).
- `createArenaRenderer({ sceneEl, rootEl })` يبني الساحة إجرائيًا لكل مشهد ويعيد واجهة:
  `reset(level)`, `stopAnimations()`, `moveRobot(from,to,ms)`, `jumpRobot(from,to,ms)`, `rotateRobot(from,toDir,ms)`, `bumpRobot(dir,ms)`, `collectBattery(x,z,ms)`.
- `prim(geometryName, geometryParams, material, extra)` — 4 وسائط: الأول اسم الهندسة، الثاني خصائص الهندسة، الثالث خصائص المادة، الرابع خصائص إضافية للكيان.
- **مواد shader: flat:** لا تضع `emissive` أو `emissiveIntensity` مع `shader: flat` (A-Frame يحذر من schema). اللون يكفي.
- كاميرا المحاكي: المكوّن `orbit-camera` مثبّت على `#sim-camera-rig` (كائن عادي) ويستخدم `Matrix4.lookAt(position, target, up)`.

### 5.2 نظام الإحداثيات
- الشبكة `5×5`: `x` (عمود) و `z` (صف) من 0..4. التحويل: `X = x - 2`, `Z = z - 2`، و`Y` للأعلى.
- الاتجاهات: `0=N(-Z)`, `1=E(+X)`, `2=S(+Z)`, `3=W(-X)`. الدوران: `rotation.y = -dir * PI/2`.
- **اتجاهات بدايات المستويات الفعلية:**
  - 1: `(0,2)` شرق — بطارية `(3,2)` — `[F,F,F]` — par 3.
  - 2: `(0,4)` شمال — بطارية `(2,2)`، جدران `(1,3),(1,4)` — `[F,F,R,F,F]` — par 5.
  - 3: `(0,2)` شرق — صخرة `(1,2)`، بطارية `(3,2)` — `[JUMP,F]` — par 2.
  - 4: `(0,4)` شمال — بطاريات `(0,3),(1,3),(1,4)`، جدران `(2,3),(2,4)` — `[REPEAT 4 [F,R]]` — par 3.
  - 5: `(0,0)` شرق — بطاريات `(2,0),(4,1),(1,3)`، صخور `(4,2),(2,3)`، جدران زخرفية بالصف `(4)` — `[REPEAT 4 [F], R, F, JUMP, R, F, JUMP]` — par 8.

### 5.3 منطق الأوامر
- `FORWARD`: خطوة واحدة للأمام؛ التصادم مع جدار/صخرة/حد = فشل فوري.
- `RIGHT` / `LEFT`: دوران 90° في المكان.
- `JUMP`: مربعان للأمام بقوس؛ الوسط فارغ أو صخرة (لا جدار)؛ الهبوط داخل الحدود وليس جدارًا ولا صخرة؛ البطارية تُجمع عند الهبوط فقط (ووسط القفزة لا يُجمع).
- `REPEAT 2..5`: حاوية تُكرّر الداخل؛ تداخل حتى 4 مستويات؛ الخامس يُرفض مع Toast.
- **الكتل:** كل أمر = 1، والحاوية = 1 + ما بداخلها. النجوم: 3 إذا `<= par`، 2 إذا `<= par + 2`، وإلا 1.
- التصادم: إيقاف فوري، `.is-failed` على الكتلة المتسببة، ارتداد + حلقة حمراء + Toast عربي.
- الفوز فور جمع كل البطاريات حتى لو بقيت أوامر؛ وإلا `onIncomplete` + Toast عند انتهاء البرنامج.

### 5.4 الواجهة / إدارة البرنامج
- `state.program`: شجرة `{id, type}` أو `{id, type:'repeat', count, children}`؛ `state.openRepeatIds` مكدّس المجموعات المفتوحة؛ REPEAT جديد يُفتح تلقائيًا؛ `#close-repeat-btn` يغلق الأعمق؛ `#repeat-mode-chip` يعرض «داخل التكرار ×N (مستوى D)».
- النقر على أمر ذري يحذفه؛ النقر على رأس REPEAT يحذف المجموعة؛ زر `×N` يبدّل 2→3→4→5→2.
- أثناء التشغيل يُقفل التحرير ويتحول الزر إلى «إيقاف وإعادة الضبط» (`.is-stop`).
- **«إعادة الضبط» / زر إعادة المحاولة في نافذة الفوز:** يعيد الروبوت والبطاريات للبداية **مع الاحتفاظ بالبرنامج** (لتحسين النجوم). «مسح الكل» هو الذي يفرّغ البرنامج. (اختبارات E2E تتحقق من ذلك صراحةً.)

### 5.5 التخزين
- `localStorage['codebot_ar_progress']` = `{ version: 1, maxUnlockedLevel: 1..5, stars: { [id]: 1..3 }, soundMuted: boolean }`.
- قراءة/كتابة داخل try/catch؛ الفوز يفتح التالي ويحفظ أعلى النجوم.

### 5.6 الأصوات
- `SoundEngine` يُنشئ `AudioContext` عند أول تفاعل (`sound.unlock()`)؛ الكتم محفوظ في `soundMuted` ويُحدّث أيقونة الزر (`volume-2` / `volume-x`) و`aria-label`.

### 5.7 AR / الرجوع الآمن
- `enterArMode()` يتحقق من `window.isSecureContext` و `navigator.mediaDevices.getUserMedia`؛ عند الغياب: Toast عربي والبقاء في المحاكي (يعيد `false`).
- `enterArMode()` يبدّل الأصناف `is-active` بين `#ar-pane` و `#sim-pane`، يوقف مشهد المحاكي مؤقتًا، يعرض `#ar-overlay`، ثم `system.start()` مع مهلة `AR_START_TIMEOUT_MS = 15000`.
- أحداث: `arReady` / `arError` على `#ar-scene`، و`targetFound` / `targetLost` على `#ar-target` (يُطلقها MindAR في `updateWorldMatrix`).
- `fallbackToSim(message, icon)` يوقف الكاميرا والمسارات، يعيد المحاكي، يخفي الـ overlay، ويظهر Toast.
- `stopArCamera()` يلفّ `system.stop()` بـ try/catch، يوقف مسارات الفيديو ويزيل عناصر `<video>`، ويُستدعى عند تبديل الوضع أو `pagehide`/`beforeunload`.
- **التتبّع:** أول `targetFound` في الجلسة يُظهر Toast («ظهرت البطاقة! …») مع صوت؛ المرات التالية لا تكرر الإشعار. `targetLost` يعيد إرشادات المسح ونص «أعد توجيه الكاميرا نحو البطاقة المطبوعة».

### 5.8 تدفّق الموبايل AR-first (المرحلة 7-ب)
- `isHandheldDevice()`: UA موبايل/تابلت (`Android|iPhone|iPad|iPod|Mobile|HarmonyOS|Opera Mini`) **أو** (`pointer: coarse` + `maxTouchPoints > 0` + عرض ≤ 900).
- `canUseCameraHere()`: `window.isSecureContext && navigator.mediaDevices?.getUserMedia`.
- `maybeShowArIntro()` يُستدعى في نهاية `init()`: إن كان الجهاز محمولًا وليس في الرابط `?sim=1` يفتح `#ar-intro` (`openArIntro`). سطح المكتب (Playwright desktop UA) لا يرى الشاشة إطلاقًا.
- `openArIntro()` يضيف/يزيل `hidden` من `#intro-https-note` حسب `canUseCameraHere()` (روابط HTTP على الشبكة تُظهر ملاحظة HTTPS فورًا).
- زر `#intro-start-btn`: `sound.unlock/click` → إن تعذّر السياق الآمن: يظهر الملاحظة + اهتزاز البطاقة `.is-shake` + Toast، وتبقى الشاشة مفتوحة. وإلا `closeArIntro()` ثم `enterArMode()`.
- زر `#intro-sim-btn`: يغلق الشاشة ويدخل `enterSimMode()`.
- `closeArIntro()` يخفي `#ar-intro` ويطلق `resize` لتحديث أبعاد كانفس A-Frame.
- شاشة الترحيب z-index 150 (فوق الشريط/المساحة، تحت شاشة الإقلاع 200).

### 5.9 طبقة AR والـ CSS
- **فيديو الكاميرا:** MindAR يضيف `<video>` داخل `#ar-pane` بـ `z-index:-2` ويحسب أبعاده inline. Tailwind preflight يفرض `video { max-width:100%; height:auto }` فيسحق الفيديو → القاعدة الإلزامية:
  `#ar-pane > video, #ar-pane video { max-width: none !important; max-height: none !important; object-fit: cover; pointer-events: none; background: #020617; }`
- ترتيب الطبقات: `#scene-layer` (z=1، bg `--bg-deep`) → `#ar-pane.is-active` (z=2، bg `#020617`) → `<video>` (z=-2 داخل سياق التراص، يُرسم فوق خلفية `#ar-pane`) → `<a-scene>`/كانفس شفاف (`alpha: true`) → `#ar-overlay` (z=20، `pointer-events:none`) → `#workspace` (z=35) → `#topbar` (z=40) → النوافذ (z=80) → الـ toasts (z=120) → `#ar-intro` (z=150) → `#boot-screen` (z=200).
- **حالات overlay:** في وضع المسح يظهر الشريط العلوي للشارة + مربع المسح + تلميح سفلي. عند `.is-tracking`: يُخفى مربع المسح والتلميح (`opacity:0; visibility:hidden`) ويصبح خلفية الـ overlay `none` لتبقى الساحة مكشوفة تمامًا، وتتحول شارة الحالة للأخضر.
- **مهم:** لا تضع `visibility` ضمن `transition` لمربع المسح/التلميح (كان يسبب تأخر عودة الإرشادات بعد `targetLost`)؛ `visibility` تُقلب فورًا و`opacity` وحدها تتحرك.
- **وضع AR:** `setModeButtons('ar')` تضيف `.is-ar-mode` على `#app` فتخفف خلفيات الشريط العلوي ولوحة العمل (`app-shell.is-ar-mode …`) ليظهر الفيديو خلف الزجاج.
- **اتجاه الساحة على البطاقة:** `#ar-root` داخل `#ar-target` يحمل `rotation="90 0 0" scale="0.155 0.155 0.155"`.
  - `rotation="90 0 0"` يجعل «أعلى الساحة» (+Y المحلي) يخرج من البطاقة نحو الكاميرا (+Z في فضاء الهدف)، و«شمال الساحة» (-Z المحلي) نحو أعلى البطاقة (+Y).
  - **لا تعد إلى `-90 0 0`:** كان يضع الساحة تحت البطاقة ويظهر قاعدتها الداكنة (`#0b1226`) كأنها تغطي الكاميرا.
  - المقياس 0.155 يجعل الساحة (5.56 وحدة) ≈ 0.86 من عرض البطاقة.
- **شكل فيديو البطاقة في الاختبار:** إطار 640×480 يُعرض بـ 1125×844 (cover) على شاشة 390×844، أي قص جانبي؛ على هاتف حقيقي أبعاد الكاميرا مختلفة وسيظهر كامل البطاقة عندما تكون في الإطار.

### 5.10 الخادم والشهادة
- `server.js`: `http.createServer` (منفذ 8080) + `https.createServer` (منفذ 8443) بنفس المعالج `handleRequest`؛ GET/HEAD فقط؛ `.mind` بـ `application/octet-stream`؛ `BLOCKED = [server.js, certs/]`؛ التحقق من المسار بعد `decodeURIComponent` ورفض `\0` و`..`.
- `certs/` مولّدة بـ `selfsigned` (سكربت `make-cert.js` في مجلد الأدوات) لمدة 825 يومًا، `keySize 2048`، `sha256`، SANs: DNS `localhost` + IP `192.168.1.8` + IP `127.0.0.1`.
- إن تغيّر IP الكمبيوتر: أعد التوليد (أو ولّد شهادة جديدة بـ `openssl`/`selfsigned`) وأضف الـ IP الجديد إلى `altNames` ثم استبدل الملفين في `certs/`.
- الخادم يطبع كل عناوين IPv4 غير الداخلية (يتجاهل `169.254.*`).

### 5.11 واجهة الاختبار `window.CodeBot`
- `getState()` يعيد: `levelId, mode, running, program, openRepeatIds, progress, arStarted, arReady, arTracking, introOpen`.
- `loadLevel(id)` يحمّل المستوى بدون إشعار.

---

## 6) سجل المراحل (Stage Log)

### المرحلة 1 — الهيكل الأساسي + `PROGRESS.md` ✅
- أُنشئت المجلدات `css/`, `js/`, `assets/`.
- `index.html`: RTL عربي، استدعاءات CDN بالترتيب الصحيح (Tailwind → CSS → A-Frame 1.5.0 → MindAR 1.2.5 → Lucide → module `app.js`).

### المرحلة 2 — بيانات المستويات ✅
- 5 مستويات كاملة مع `referenceSolution` و `par` (انظر 5.2).

### المرحلة 3 — المحاكي ثلاثي الأبعاد ✅
- `orbit-camera` + `createArenaRenderer` (أرضية بلاطات، جدران بشرائط كهرمانية، صخور Dodecahedron، بطاريات نيون، روبوت متعدد الأجزاء بسهم أمامي).
- إصلاحات أثناء التطوير: توقيع `prim` رباعي الوسائط، و`Matrix4.lookAt` في `orbit-camera`.
- إصلاح لاحق: إزالة `emissive/emissiveIntensity` من كل مواد `shader: flat` (تحذيرات schema في A-Frame).

### المرحلة 4 — واجهة عربية RTL ✅
- شريط علوي، بطاقة مهمة، مساحة عمل (لوحة 5 أوامر + قائمة البرنامج + عدّاد + مسح/تشغيل)، نوافذ المستويات/الفوز، Toasts، Confetti، تحديث أيقونات Lucide عبر `refreshIcons()`.

### المرحلة 5 — المفسّر ومحرك التنفيذ ✅
- تحقق كامل من البرنامج (فارغ، عمق > 4، حاوية فارغة، حدود)؛ تفكيك REPEAT؛ `planCommand/applyCommand`؛ تنفيذ تدريجي مع `.is-active` على الكتل وآبائها و`.is-failed` عند التصادم؛ إيقاف آمن عبر `abort()`.

### المرحلة 6 — الصوت + الحفظ + التلعيب ✅
- `SoundEngine`، `loadProgress/saveProgress`، فتح المستوى التالي، أعلى النجوم، كتم محفوظ.

### المرحلة 7 — WebAR (MindAR) + الأصول ✅
- [x] كود MindAR مدمج في `index.html` و `js/app.js` (بدء/إيقاف/أحداث/رجوع آمن).
- [x] توليد `assets/marker-print.png` (1200×1600) عبر Playwright من قالب HTML عربي (`marker.html` + `make-marker.js` في مجلد الأدوات).
- [x] تجميع `assets/targets.mind` (954,370 B) من نفس البطاقة عبر MindAR Image Target Compiler (سكربت `compile-mind2.js`)، وتم التحقق من التتبّع الفعلي لاحقًا.
- [x] إصلاح CSS لفيديو الكاميرا (Tailwind preflight كان يسحقه): القاعدة في 5.9.
- [x] إصلاح اتجاه `#ar-root` من `-90 0 0` إلى `90 0 0` بعد اكتشاف أن الساحة كانت تُعرض من الأسفل (قاعدة داكنة تغطي الفيديو).
- [x] اختبار: كاميرا وهمية + `arReady` و`targetFound/targetLost` محاكاة + تتبّع حقيقي بإطار Y4M.

### المرحلة 7-ب — تجربة موبايل AR-first + خادم HTTPS ✅
- [x] `#ar-intro`: شاشة ترحيب عربية للموبايل (شعار، عنوان، 3 خطوات، صورة البطاقة + زر تحميل، زر «ابدأ تجربة الواقع المعزز»، زر «تجربة المحاكاة 3D»، ملاحظة HTTPS عند الحاجة، سطر خصوصية).
- [x] منطق `isHandheldDevice / canUseCameraHere / openArIntro / closeArIntro / maybeShowArIntro` و`?sim=1`.
- [x] تحسين `#ar-overlay` ليكون غير معطّل عند التتبّع + شفافية زجاجية في `.is-ar-mode` + إشعار أول اكتشاف (مرة واحدة) + نص حالة جديد.
- [x] إصلاح تأخير عودة إرشادات المسح بعد `targetLost` (إزالة `visibility` من الانتقالات).
- [x] `server.js` + `start-server.bat` + `certs/dev-cert.pem` + `certs/dev-key.pem`.
- [x] اختبارات: انظر 6.1.

### المرحلة 8 — الاختبار الشامل + README + PROGRESS ✅
- [x] `README.md` كامل بالعربية (تشغيل كمبيوتر/موبايل، لعب، معمارية، جداول الربط الأكاديمي، اختبار، استكشاف أخطاء، خصوصية).
- [x] تحديث `PROGRESS.md` (هذا الملف).

### 6.1 نتائج الاختبارات النهائية

جميع الاختبارات عبر Playwright مع Microsoft Edge headless (SwiftShader) وخادم المشروع على `8080/8443`. الأدوات موجودة في `C:\Users\MoeFolder\AppData\Local\Temp\opencode\codebot-tools\` (ليست جزءًا من التسليم).

| الأداة | النطاق | النتيجة |
|-------|--------|---------|
| `e2e-core.js` | E2E سطح المكتب 1440×900: 12 قسمًا (التحميل، المستويات المقفلة، الحلول المرجعية لكل المستويات، النجوم 3/2/1، التصادم وعدم الاكتمال، REPEAT المتداخل والعمق، الإيقاف/إعادة الضبط، كاميرا المدار، الحفظ والكتم بعد إعادة التحميل، الاستجابة على 5 مقاسات، الأخطاء) | **126/126 ✅** — `console errors: []`، `page errors: []` |
| `mobile-check.js` | تدفّق الموبايل 390×844 لمس: ظهور الترحيب، ملاءمته، بدء الكاميرا، تغطية الفيديو، إخفاء إرشادات التتبّع، إشعار أول اكتشاف (مرة واحدة)، عودة الإرشادات عند الفقد، الرجوع للمحاكي وإضافة أمر | **19/19 ✅** |
| `server-mobile-check.js` | خادم المشروع: `https://192.168.1.8:8443/` سياق آمن + كاميرا + MindAR؛ `http://192.168.1.8:8080/` ملاحظة HTTPS + رفض لطيف + Toast؛ `?sim=1` | **9/9 ✅** |
| `ar-play-real.js` | تتبّع حقيقي من إطار «مكتب + البطاقة» عبر Y4M: `targetFound`، ظهور الساحة والروبوت على البطاقة، إضافة 3 أوامر باللمس، تشغيل وحركة الروبوت، الفوز 3 نجوم في AR، الرجوع للمحاكي وتحرير الكاميرا | **7/7 ✅** |
| فحوص Shell | `https` app.js 200، حجب `dev-key.pem` و`server.js` و`../` (404)، وصول LAN HTTP/HTTPS (200) | ✅ |

- **لقطات مرجعية في مجلد الأدوات:** `m-01-intro.png` (شاشة الترحيب)، `m-02-ar-scan.png` (وضع المسح)، `ar-real-tracked.png` (الساحة على البطاقة بعد تتبّع حقيقي)، `ar-play-02-running.png` (تشغيل البرنامج في AR)، `ar-play-03-win.png` (نافذة الفوز في AR)، `srv-02-http-intro.png` (ملاحظة HTTPS على HTTP)، `e2e-vp-*.png` (الاستجابة).

### 6.2 أخطاء اكتُشفت وأُصلحت خلال الاختبار النهائي
1. **فيديو AR مسحوق/مقصوص:** `max-width:100%` من Tailwind preflight → أُصلح بقاعدة `#ar-pane video`.
2. **شاشة AR معتمة بالكامل عند التتبّع الحقيقي:** كان سببها `#ar-root rotation="-90 0 0"` (الساحة تحت البطاقة وقاعدتها تغطي الكاميرا) → صُحّح إلى `90 0 0`.
3. **تأخّر عودة مربع المسح بعد `targetLost`:** `visibility` داخل `transition` → أُزيل من الانتقالات.
4. **404 لأيقونة الموقع:** أُضيف favicon SVG كـ data URI في `<head>` → لا أخطاء Console.
5. **تحذيرات A-Frame لمادة flat:** أُزيلت خصائص `emissive` من مواد `shader: flat`.
6. **أخطاء اختبار (لا علاقة لها بالتطبيق) صُحّحت في `e2e-core.js`:** عدد البطاريات المتوقع في المستوى 1 (1 وليس 5)، النقر على بطاقة مستوى مقفلة (`force: true` بسبب `aria-disabled`)، توقّع موقع الروبوت بعد JUMP في المستوى 3 (world `(0,0)` وليس `(-2,-2)`)، خطوات «إعادة المحاولة» التي تُبقي البرنامج (إضافة «مسح الكل» قبل بناء الحل التالي)، واستبدال حذف `RIGHT` بحذف `FORWARD` في تمرين REPEAT للمستوى 4.

---

## 7) المخاطر / القيود المعروفة

- **لم تُجرَّب بعد على هاتف حقيقي بكاميرا حقيقية:** التتبّع الحقيقي تم بإطار Y4M اصطناعي (مكتب + البطاقة) عبر كاميرا Chromium الوهمية، وليس بكاميرا هاتف وإضاءة غرفة فعلية. يلزم تجربة ميدانية واحدة على الأقل (طباعة A5، إضاءة جيدة، Wi-Fi مشترك).
- **شهادة تطوير موقّعة ذاتيًا:** المتصفح على الهاتف يعرض تحذيرًا مرة واحدة. إن تغيّر IP الكمبيوتر يجب إعادة توليد الشهادة أو استخدام `localhost`. لا تستخدم للإنتاج.
- **تحذير Tailwind CDN** «should not be used in production» متوقع ومقبول حسب المواصفة.
- **تحذير A-Frame** `useLegacyLights deprecated` من المكتبة نفسها وليس من الكود.
- **يحتاج إنترنت** لتحميل CDN (Tailwind، A-Frame، MindAR، Lucide، الخطوط) — لا نُسخ محلية.
- **الأداء:** في بيئات بدون GPU (SwiftShader) يكون التنفيذ أبطأ؛ على الهواتف الحديثة يعمل WebGL بشكل طبيعي.
- **إعادة توليد `targets.mind`:** أي تعديل على تصميم `marker-print.png` يستلزم إعادة التوليد من MindAR Compiler واستبدال الملفين معًا.

---

## 8) ما يجب أن يعرفه الوكيل التالي (Next Moves / Handoff)

1. **قبل أي تعديل:** شغّل `node server.js` وافتح `http://localhost:8080/`، ثم نفّذ اختبار الانحدار (سكربتات الأدوات في `...\Temp\opencode\codebot-tools\`):
   - `$env:CODEBOT_URL='http://127.0.0.1:8080/'; node e2e-core.js` (انتظر ~5–7 دقائق؛ يجب أن يعطي 126/126).
   - `node mobile-check.js` (19/19، يستخدم الخادم على 8123 أو عدّل الرابط).
   - `node server-mobile-check.js` (9/9، يتطلب `node server.js` من جذر المشروع).
   - `node ar-play-real.js` (7/7، تتبّع حقيقي + لعب داخل AR).
2. **لا تكسر:** `#ar-root rotation="90 0 0"`، قاعدة `#ar-pane video`، `alpha: true` في `#ar-scene`، ترتيب تحميل A-Frame قبل MindAR، عزل `#scene-layer` بـ `dir="ltr"`، إبقاء `autoStart: false`.
3. **عند تعديل تصميم البطاقة:** أعد توليد `marker-print.png` ثم `targets.mind` من نفس الصورة وتحقق بـ `ar-play-real.js`.
4. **أفكار تحسين مستقبلية (اختيارية):** إضافة زر «تجربة AR» داخل المحاكي على الموبايل، حفظ آخر وضع (AR/Sim) في التخزين، إعادة توليد الشهادة تلقائيًا عند تغيّر IP (سكربت `npm run cert`)، اختبار ميداني حقيقي وتوثيق الملاحظات هنا.
