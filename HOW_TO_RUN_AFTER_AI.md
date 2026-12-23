# دليل تشغيل مشروع EVENTIFY بعد إضافة الذكاء الاصطناعي (رفيق AI)

يوضّح هذا الملف خطوات سحب وتشغيل المشروع كاملاً مع خدمة الذكاء الاصطناعي (`ai-service`)، سواء عبر **Docker** (الموصى به للتيم) أو يدوياً عبر **XAMPP** (للأجهزة ذات الرام المحدودة).

---

## الخطوة 0: سحب آخر نسخة من GitHub (للجميع)

```bash
git pull origin main
```

---

## الطريقة الأولى: التشغيل عبر Docker (أمر واحد — موصى بها للتيم)

### المتطلبات
- **Docker Desktop** مُثبّت ومُشغَّل (يُفضّل رام `8 GB` فأكثر).
- *(اختياري للتشغيل المحلي بدون مفتاح API)*: برنامج **Ollama** على جهازك.

### الخطوات
1. **(اختياري للعمل المحلي المجاني)** شغّل نموذج Ollama المحلي على جهازك:
   ```bash
   ollama pull qwen2.5:0.5b
   ollama serve
   ```
   > حاوية `ai-service` داخل Docker مهيأة للاتصال تلقائياً بـ `OLLAMA_URL=http://host.docker.internal:11434`. وفي حال استخدام مفتاح **Gemini** أو **OpenAI** من لوحة المدير، لا يلزم تشغيل Ollama.

2. من المجلد الرئيسي للمشروع (`EVENTIFY-PROJECT/`) شغّل كل الخدمات:
   ```bash
   docker compose up --build
   ```
   سيتم تلقائياً بناء وتشغيل:
   - `eventify-mysql` (`MySQL 8.0` على المنفذ `3306`)
   - `eventify-ai-service` (`FastAPI + LangChain + RAG + Pipecat` على المنفذ `8001`)
   - `eventify-backend` (`Laravel` على المنفذ `8000` — ينفّذ `php artisan migrate --force` و`db:seed` تلقائياً)
   - `eventify-frontend` (`React + Vite` على المنفذ `5173`)

3. افتح المتصفح على: `http://localhost:5173`

---

## الطريقة الثانية: التشغيل المحلي عبر XAMPP (بدون Docker — أخف على الرام)

تُشغَّل هنا `4` نوافذ طرفية (Terminals) إلى جانب قاعدة البيانات، بالترتيب التالي:

### 1) تجهيز قاعدة البيانات (XAMPP أو SQLite)
- افتح لوحة **XAMPP** وشغّل خدمة **MySQL**، ثم أنشئ قاعدة بيانات باسم `eventify`.
  *(أو استخدم `SQLite` محلياً إذا كان مفعّلاً في إعدادات Laravel لديك)*.

### 2) تشغيل خادم النموذج المحلي (`Ollama`)
*(في نافذة طرفية 1 — إذا لم تستخدم مفتاح Gemini أو OpenAI)*:
```powershell
ollama pull qwen2.5:0.5b
ollama serve
```
يعمل على المنفذ `11434`.

### 3) تشغيل خدمة الذكاء الاصطناعي (`ai-service/`)
*(في نافذة طرفية 2)*:
```powershell
cd ai-service
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8001
```
للتحقق أنها تعمل افتح: `http://127.0.0.1:8001/health` (يجب أن يرجع `"ok": true`).

### 4) تشغيل الباك إند (`eventify-backend/`)
*(في نافذة طرفية 3)*:
- تأكد في ملف `.env` الخاص بـ `eventify-backend` من إعدادات قاعدة البيانات (`DB_*`) ومن إضافة رابط خدمة الذكاء الاصطناعي:
  ```env
  AI_SERVICE_URL=http://127.0.0.1:8001
  ```
- ثم نفّذ:
  ```powershell
  cd eventify-backend
  composer install
  php artisan migrate --seed
  php artisan serve --host=127.0.0.1 --port=8000
  ```
  > أمر `php artisan migrate --seed` ضروري في أول تشغيل لإنشاء جداول الذكاء الاصطناعي (`ai_provider_configs`, `ai_conversations`, `ai_messages`, `ai_memories`, `ai_knowledge_documents`) وبذورها الأولية (`AiSeedSeeder`).

### 5) تشغيل الواجهة الأمامية (`Frontend/`)
*(في نافذة طرفية 4)*:
```powershell
cd Frontend
npm install
npm run dev
```

---

## روابط التحقق بعد التشغيل

| الجزء | الرابط | الملاحظة |
| :--- | :--- | :--- |
| **الواجهة الرئيسية** | `http://localhost:5173/` | افتح عبر `localhost` وليس `127.0.0.1` لتفادي قيود `CORS`. |
| **شات رفيق AI** | `http://localhost:5173/app/rafeeq` | بعد تسجيل الدخول بحساب طالب أو مستخدم. |
| **لوحة AI Hub (للمدير)** | `http://localhost:5173/admin/ai-hub` | لتفعيل `Gemini / OpenAI / Ollama` ورفع ملفات `RAG` (يتطلب حساب `admin`). |
| **فحص الباك إند** | `http://127.0.0.1:8000/api/v1/events` | يرجع `200 OK` وقائمة الفرص. |
| **فحص خدمة AI** | `http://127.0.0.1:8001/health` | يرجع `{"ok": true, ...}` وعدد وثائق `RAG`. |

---

## تنبيهات وحلول سريعة للمشاكل الشائعة
- **رسالة «تعذّر الاتصال بخدمة الذكاء الاصطناعي على المنفذ 8001»:** تأكد من تشغيل `uvicorn main:app --host 127.0.0.1 --port 8001` ومن أن `AI_SERVICE_URL=http://127.0.0.1:8001` (أو `http://ai-service:8001` في Docker).
- **مشكلة CORS في المتصفح:** `Laravel` يسمح افتراضياً بـ `http://localhost:5173`؛ افتح الرابط بـ `localhost:5173` (أو أضف `http://127.0.0.1:5173` إلى `CORS_ALLOWED_ORIGINS` في `.env` بالباك إند).
- **تفعيل مفتاح Gemini أو OpenAI بدل Ollama:** سجّل الدخول كـ **Admin** وافتح `/admin/ai-hub` ← أدخل المفتاح ← اضغط اختبار وحفظ.
- **الصوت (الميكروفون):** يعمل عبر متصفح Chrome أو Edge على `http://localhost:5173`، ويستخدم `whisper-1` تلقائياً إذا فُعّل مفتاح OpenAI أو `Web Speech API` من المتصفح بدونه.
