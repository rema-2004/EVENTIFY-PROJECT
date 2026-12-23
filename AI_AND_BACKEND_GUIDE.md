# الدليل المعماري والتقني لمنظومة الذكاء الاصطناعي والباك إند في EVENTIFY

يشرح هذا الملف بشكل متكامل آلية عمل الذكاء الاصطناعي (**رفيق AI** و**AI Hub** و**RAG** و**Pipecat**) عبر كلٍّ من:
1. **خدمة الذكاء الاصطناعي المستقلة (`ai-service/`)** المبنية بـ Python (FastAPI + LangChain + Pipecat).
2. **الخادم الخلفي (`eventify-backend/`)** المبني بـ Laravel (PHP + MySQL/SQLite) وحلقة الوصل مع قاعدة البيانات والواجهة الأمامية.

---

## 1. المعمارية العامة وتدفق البيانات

تم فصل منطق الذكاء الاصطناعي وتشغيل نماذج اللغة والـ RAG والصوت في خدمة بايثون مستقلة على المنفذ `8001` (`ai-service`)، بينما يتولّى `eventify-backend` على المنفذ `8000` التوثيق والصلاحيات وحفظ الجلسات والذاكرة في قاعدة البيانات وتجهيز سياق الطالب والمنصة الحيّ.

```mermaid
flowchart LR
    FE["الواجهة الأمامية React (5173)"] -->|REST API + Bearer Token| BE["Laravel Backend (8000)"]
    BE -->|SQL / Eloquent| DB[("قاعدة البيانات MySQL / SQLite")]
    BE -->|"HTTP JSON / Multipart (AiServiceClient)"| AI["Python AI Service (8001)"]
    AI -->|ChatOpenAI| OAI["OpenAI API"]
    AI -->|ChatGoogleGenerativeAI| GEM["Google Gemini API"]
    AI -->|ChatOllama| OLL["Ollama المحلي (11434)"]
```

### رحلة رسالة واحدة في محادثة رفيق

```mermaid
sequenceDiagram
    participant U as الطالب (React)
    participant L as Laravel (AiAssistantController)
    participant D as قاعدة البيانات
    participant C as AiServiceClient
    participant P as Python ai-service (FastAPI)
    participant A as RafeeqLangChainAgent + RAG

    U->>L: POST /api/v1/ai/chat (message, conversation_id)
    L->>D: جلب آخر 10 رسائل (Short-Term) + AiMemory (Long-Term)
    L->>D: حفظ رسالة المستخدم في ai_messages
    L->>C: تجميع student_context + platform_events + site_context + provider_override
    C->>P: POST /api/agent/chat
    P->>A: البحث في SimpleRagStore + توجيه النية / استدعاء LangChain + Tools
    A-->>P: الرد + sources + new_memories + tools_used
    P-->>C: JSON Response
    C-->>L: إعادة النتيجة إلى Controller
    L->>D: حفظ رد الذكاء في ai_messages + حفظ الحقائق الجديدة في ai_memories
    L-->>U: إرجاع المحادثة والرد والذاكرة
```

---

## 2. شرح مجلد الذكاء الاصطناعي (`ai-service/`)

يحتوي مجلد [`ai-service/`](ai-service/) على خدمة FastAPI مستقلة (الإصدار `2.0.0`) تعمل على المنفذ `8001` (يُقرأ من `AI_SERVICE_PORT` في [`config.py`](ai-service/config.py)).

### هيكل الملفات في `ai-service/`

| الملف | الدور الرئيسي |
| :--- | :--- |
| [`main.py`](ai-service/main.py) | نقطة تشغيل FastAPI، تهيئة CORS، تعريف نماذج Pydantic، وتوفير مسارات REST وWebSocket. |
| [`config.py`](ai-service/config.py) | تحميل متغيرات `.env` وتحديد مسارات `data/` و`uploads/` و`seed_knowledge.json` و`providers.json` و`vector_index.json`. |
| [`agent/rafeeq_agent.py`](ai-service/agent/rafeeq_agent.py) | قلب الوكيل الذكي `RafeeqLangChainAgent`: الأدوات، فهم اللهجة العربية، متابعة السياق، وبناء Prompt. |
| [`agent/tech_knowledge.py`](ai-service/agent/tech_knowledge.py) | قاعدة الشرح التقني السليم والبحث عن الكيانات والأشخاص داخل المنصة لحماية النماذج المحلية الصغيرة. |
| [`rag/store.py`](ai-service/rag/store.py) | محرك البحث `SimpleRagStore` الذي يدمج خوارزمية **BM25** مع تشابه المتجهات (`cosine similarity`). |
| [`rag/text_utils.py`](ai-service/rag/text_utils.py) | تقطيع النصوص (`RecursiveCharacterTextSplitter`) وتطبيع العربية وإزالة السوابق (`ال، وال، بال...`). |
| [`rag/loader.py`](ai-service/rag/loader.py) | استخراج النصوص النظيفة من ملفات `.pdf` (عبر `pypdf`) و`.json` و`.txt` و`.md`. |
| [`providers/hub.py`](ai-service/providers/hub.py) | إدارة مزوّدي النماذج (`OpenAI`, `Gemini`, `Ollama`)، إخفاء المفاتيح، وجلب النماذج المتاحة حيّاً. |
| [`voice/pipecat_pipeline.py`](ai-service/voice/pipecat_pipeline.py) | معالجة الصوت باستخدام **Pipecat** (`RafeeqPipecatAgentProcessor`) وتحويل الصوت لنص (`whisper-1` / Web Speech). |
| [`data/seed_knowledge.json`](ai-service/data/seed_knowledge.json) | `9` وثائق تأسيسية ثنائية اللغة تغطي دليل EVENTIFY والتخصصات التقنية والهندسية. |
| [`Dockerfile`](ai-service/Dockerfile) و[`requirements.txt`](ai-service/requirements.txt) | تعريف الحزم وبناء حاوية Docker الخاصة بخدمة البايثون. |

---

### 2.1 الوكيل الذكي (`agent/rafeeq_agent.py` و`agent/tech_knowledge.py`)

يعمل الصف `RafeeqLangChainAgent` بعدّة طبقات متكاملة تضمن سرعة الرد ودقته حتى عند تشغيل نموذج محلي خفيف مثل `qwen2.5:0.5b`:

1. **تطبيع اللغة العربية وفهم النوايا:**
   - الدالة `_norm_ar(text)` تزيل التشكيل وتوحّد أشكال الألف (`أ إ آ ٱ` ← `ا`) والتاء المربوطة (`ة` ← `ه`) والياء (`ى ئ` ← `ي`).
   - الدالة `_is_howto_question(qn)` تجمع بين أدوات الاستفهام والطلب في اللهجة العامية والفصحى (`كيف`, `شو اعمل`, `خطوات`, `مشان`, `بدي`) وأفعال المنصة (`اسجل`, `انشئ فريق`, `ارفع السي في`, `اسلم مشروع`, `الغي طلب`, `حساب جديد`) لتوجيه الأسئلة الإجرائية فوراً.
2. **معالجة السياق والمتابعة:**
   - `_find_recent_event_in_history`: يكتشف الفعالية المذكورة في الرسائل السابقة عند طرح سؤال متابعة بضمير مثل *"كيف ممكن أسجل فيها؟"*، مع التحقق من توافق التصنيف (عدم الخلط بين ورشة عمل ومسابقات).
   - `_find_mentioned_event` و`_format_single_event_reply`: يعرض بطاقة متكاملة لأي فعالية يُذكر اسمها في السؤال (الوصف، الشروط، المنظمة، آخر موعد، والرابط المباشر).
3. **معالجة الكيانات والتخصصات (`tech_knowledge.py`):**
   - `match_entity_lookup_reply`: عند سؤال مثل *"بتعرف فلان؟"* يبحث داخل حساب الطالب، المنظمات المعتمدة، الفعاليات، والفرق (بما فيها اسم قائد الفريق `leader_name`)، وإذا لم يوجد يوضّح حدود بياناته بصدق دون اختلاق معلومات.
   - `match_tech_concept_reply`: يوفّر شروحات دقيقة ومرتّبة لأبرز اللغات والمجالات (`PHP/Laravel`, `Python`, `JavaScript/React`, `SQL/MySQL`, `HTML/CSS/UI-UX`, `C++/Java/Algorithms`, `Git/Docker/REST`, `AI/RAG`, `Cybersecurity`, `Flutter/Engineering`) مع ربطها بالفرص المتاحة على المنصة.
4. **أدوات LangChain السبع (`_make_tools`):**
   عند تمرير السؤال إلى النموذج اللغوي (`llm.bind_tools(tools)` حتى `3` دورات استدعاء أدوات)، يمتلك رفيق `7` أدوات:
   - `search_rag_knowledge`: البحث في وثائق قاعدة المعرفة `SimpleRagStore`.
   - `lookup_platform_opportunities`: جلب الفرص والفعاليات المنشورة حالياً.
   - `lookup_open_teams`: استعراض الفرق المفتوحة والشواغر المطلوبة.
   - `lookup_verified_organizations`: عرض المنظمات المعتمدة في EVENTIFY.
   - `lookup_recent_posts`: قراءة أحدث منشورات وإعلانات المنظمات.
   - `get_student_profile`: قراءة مهارات الطالب، تسجيلاته، محفوظاته، فرقه، ومقتطف السيرة الذاتية (`cv_file_b64`).
   - `save_long_term_memory`: استخلاص وحفظ حقيقة طويلة المدى عن الطالب لإضافتها لاحقاً في MySQL.
5. **استخراج الذاكرة التلقائي وحماية الجودة:**
   - `extract_memory_candidates(user_message)` تستخرج حقائق مثل التخصص والمهارات والهدف والاسم بالصيغتين العربية والإنجليزية.
   - للنماذج المحلية الصغيرة جداً (`_TINY_LOCAL_RE`: `0.5b`, `1b`, `1.5b`) يتم تقليل طول السياق وتنظيف الحروف غير العربية وقصّ النهايات المبتورة (`_trim_incomplete_tail`) واستبدال أي ردود اعتذار أو عبارات مكسورة بنتيجة الـ RAG الموثوقة (`_build_grounded_fallback`).

---

### 2.2 محرك الـ RAG الثنائي اللغة (`rag/`)

- يبدأ `SimpleRagStore` بتحميل الفهرس المحفوظ في `data/vector_index.json`، وإذا لم يكن موجوداً يفهرس الوثائق التأسيسية التسع من `data/seed_knowledge.json` تلقائياً.
- يُقسَّم كل نص عبر `chunk_text()` باستخدام `RecursiveCharacterTextSplitter` (`chunk_size=700`, `chunk_overlap=100`).
- عند البحث في `search(query, top_k=3)`:
  - تحسب `_lexical_scores()` درجة **BM25** (`k1=1.4`, `b=0.75`) على المقاطع المطبّعة عربيّاً وإنجليزيّاً.
  - إذا توفرت متجهات التضمين (`embedding`) تُدمج النتيجة بالمعادلة: `0.65 * vec_score + 0.35 * lex`؛ وبخلاف ذلك تُعتمد درجة BM25 المعتمدة على المقاطع (`combined > 0.04`).

---

### 2.3 مركز المزوّدين (`providers/hub.py`) ومسار الصوت (`voice/pipecat_pipeline.py`)

- **`AiHubStore` في `providers/hub.py`:** يدير ثلاث جهات افتراضية (`openai`, `gemini`, `ollama`) مع حفظ الإعدادات محلياً في `data/providers.json` وإخفاء المفاتيح عبر `_mask_secret()`.
- **`fetch_provider_models`:** يتصل حيّاً بواجهات OpenAI (`/v1/models`) وGoogle Gemini (`/v1beta/models`) وOllama (`/api/tags`) لجلب النماذج الفعلية وتحديث القائمة.
- **`build_langchain_chat_model`:** يُنشئ كائن LangChain المناسب (`ChatOpenAI` أو `ChatGoogleGenerativeAI` أو `ChatOllama` مع `num_predict=150` و`keep_alive="15m"` لتسريع الاستجابة المحلية).
- **`pipecat_pipeline.py`:** يعرّف `RafeeqPipecatAgentProcessor(FrameProcessor)` لمعالجة `TextFrame` عبر وكيل LangChain، و`transcribe_audio_bytes` الذي يستخدم نموذج `whisper-1` عند توفر مفتاح OpenAI أو يشير إلى وضع `pipecat-browser-stt` لاستخدام Web Speech API في المتصفح.

---

### 2.4 نقاط نهاية خدمة البايثون (`ai-service/main.py`)

| المسار | الطريقة | الوظيفة |
| :--- | :--- | :--- |
| `/health` | `GET` | فحص الجاهزية، حالة LangChain وPipecat، وعدد وثائق ومقاطع RAG. |
| `/api/ai-hub/providers` | `GET` / `PUT` | استعراض وحفظ إعدادات المزودين والمزوّد النشط (`activeId`). |
| `/api/ai-hub/providers/{provider_id}/models` | `POST` | مزامنة قائمة النماذج المتاحة من المزوّد مباشرة. |
| `/api/ai-hub/test` | `POST` | التحقق من صحة الاتصال والمفتاح/الرابط مع المزوّد. |
| `/api/rag/documents` | `GET` / `POST` | عرض وثائق المعرفة أو إضافة وثيقة نصية وفهرستها. |
| `/api/rag/upload` | `POST` | رفع ملف (PDF/TXT/MD/JSON)، استخراج نصه، وفهرسته في RAG. |
| `/api/rag/documents/{doc_id}` | `DELETE` | حذف وثيقة ومقاطعها من الفهرس. |
| `/api/rag/search` | `POST` | البحث الدلالي/المعجمي المباشر في قاعدة المعرفة. |
| `/api/agent/chat` | `POST` | تنفيذ دورة محادثة كاملة عبر `RafeeqLangChainAgent`. |
| `/api/voice/transcribe` | `POST` | تحويل ملف صوتي إلى نص (`Whisper` أو وضع المتصفح). |
| `/api/voice/chat` | `POST` | معالجة دورة صوتية عبر `run_pipecat_voice_turn` وإرجاع نص الرد وبيانات TTS. |
| `/ws/voice` | `WebSocket` | جلسة صوت تفاعلية بالزمن الحقيقي لإطارات JSON. |

---

## 3. شرح شغل الـ AI داخل الباك إند (`eventify-backend/`)

يمثّل خادم **Laravel** الطبقة الوسيطة الآمنة بين الطالب/المدير وخدمة `ai-service`، وهو المسؤول عن تخزين كل البيانات بشكل دائم في قاعدة البيانات (MySQL / SQLite).

### 3.1 جداول قاعدة البيانات والنماذج (`Migrations` & `Models`)

| الجدول (Migration) | النموذج (Eloquent Model) | الأعمدة والوظيفة الأساسية |
| :--- | :--- | :--- |
| `ai_provider_configs` | `AiProviderConfig` | يخزن إعدادات كل مزوّد (`provider_id`, `name`, `enabled`, `is_default`, `api_key`, `base_url`, `selected_model`, `available_models`, `is_local`). |
| `ai_conversations` | `AiConversation` | جلسات محادثات رفيق لكل مستخدم (`user_id`, `title`, `pinned`, `short_term_summary`, `last_message_at`). |
| `ai_messages` | `AiMessage` | رسائل كل جلسة (`conversation_id`, `role`, `content`, `reply_to`, `provider_id`, `model`, `mode`, `sources`). |
| `ai_memories` | `AiMemory` | **الذاكرة طويلة المدى** لكل طالب (`user_id`, `category`, `label`, `content`, `pinned`). |
| `ai_knowledge_documents` | `AiKnowledgeDocument` | سجل الوثائق المعرفية المرفوعة للـ RAG (`doc_key`, `title`, `category`, `source`, `content`, `chunk_count`). |

- **البذور الأولية ([`AiSeedSeeder.php`](eventify-backend/database/seeders/AiSeedSeeder.php)):**
  يُستدعى داخل `DatabaseSeeder` (وتلقائياً عبر `ensureSeeded()` إذا كان الجدول فارغاً) لتهيئة مزوّدات `openai` و`gemini` و`ollama` (المفعّل افتراضياً على `qwen2.5:0.5b`) مع الوثائق المعرفية الأولية.

---

### 3.2 خدمة الاتصال وتجهيز السياق (`AiServiceClient.php`)

يربط [`AiServiceClient.php`](eventify-backend/app/Services/AiServiceClient.php) خادم Laravel مع `services.ai.url` (المعرّف في [`config/services.php`](eventify-backend/config/services.php) بقيمة افتراضية `http://127.0.0.1:8001`):

1. **اختيار المزوّد الفعّال (`activeProviderOverride`):** يقرأ من `ai_provider_configs` المزوّد المحدد أو الافتراضي المفعّل ويمرّر بياناته (بما فيها `api_key` و`base_url` و`selected_model`) إلى `ai-service` عند كل طلب.
2. **بناء سياق الطالب (`buildStudentContext`):** يحمّل المهارات (`skills`)، التسجيلات (`registrations`)، المحفوظات (`savedOpportunities`)، الدورات (`courses`)، التحديات (`challengeSubmissions`)، العضوية في الفرق (`teamMemberships`)، أحدث `5` إشعارات، كما يقرأ ملف السيرة الذاتية (`cv_path`) إذا لم يتجاوز `2 MB` ويرسله مرمّزاً بـ `base64` (`cv_file_b64`) ليستخرج البايثون نصه!
3. **بناء سياق الفرص والموقع (`buildPlatformEventsContext` & `buildSiteContext`):**
   - يجلب أحدث `25` فعالية منشورة (`STATUS_PUBLISHED`) مع المنظمة وتفاصيل المسابقة (`team_size`, `prize`, `participation_type`).
   - يجلب حتى `15` فريقاً مفتوحاً (مع `leader_name` والمهارات الشاغرة)، و`15` منظمة معتمدة (`STATUS_APPROVED`)، وآخر `10` منشورات.
4. **بناء الذاكرة طويلة المدى (`buildLongTermMemories`):** يجلب حتى `12` حقيقة محفوظة للمستخدم مرتّبة حسب التثبيت (`pinned`).
5. **عمليات التواصل مع `ai-service`:** `chat()`, `transcribe()`, `pushProviders()`, `syncModels()`, `testProvider()`, `uploadRagFile()`, `createRagDocument()`, `deleteRagDocument()`.

---

### 3.3 وحدات التحكم والمسارات (`Controllers` & `routes/api.php`)

#### أ) مسارات الطالب والمستخدم (محمية بـ `auth:sanctum` تحت `/api/v1/ai`)
يُديرها [`AiAssistantController.php`](eventify-backend/app/Http/Controllers/Api/V1/AiAssistantController.php):

| المسار | الطريقة | الدالة | الوصف |
| :--- | :--- | :--- | :--- |
| `/api/v1/ai/conversations` | `GET` | `conversations` | جلب كل جلسات المحادثات مرتبة بالمثبتة والأحدث مع `ai_memories`. |
| `/api/v1/ai/conversations/{conversation}/pin` | `PATCH` | `togglePin` | تثبيت أو إلغاء تثبيت محادثة للمستخدم المالك. |
| `/api/v1/ai/conversations/{conversation}` | `DELETE` | `deleteConversation` | حذف محادثة محددة. |
| `/api/v1/ai/conversations` | `DELETE` | `clearConversations` | مسح جميع محادثات الطالب. |
| `/api/v1/ai/memories` | `GET` / `POST` | `listMemories` / `storeMemory` | استعراض أو إضافة ملاحظة يدوية في الذاكرة طويلة المدى. |
| `/api/v1/ai/memories/{memory}` | `DELETE` | `deleteMemory` | حذف عنصر من الذاكرة طويلة المدى. |
| `/api/v1/ai/chat` | `POST` | `chat` | إرسال رسالة نصية عبر `handleTurn('/api/agent/chat')`. |
| `/api/v1/ai/voice/chat` | `POST` | `voiceChat` | إرسال رسالة صوتية عبر `handleTurn('/api/voice/chat')`. |
| `/api/v1/ai/voice/transcribe` | `POST` | `transcribe` | رفع ملف صوتي (حتى `10 MB`) لتحويله إلى نص. |

**آلية `handleTurn()` في `AiAssistantController`:**
- يُنشئ `AiConversation` جديداً إذا لم يُمرّر `conversation_id`.
- يسترجع آخر `10` رسائل من `ai_messages` كنافذة **الذاكرة قصيرة المدى (`shortTermHistory`)** قبل حفظ الرسالة الجديدة.
- يجمع السياق الكامل (`student_context`, `platform_events`, `site_context`, `long_term_memories`, `provider_override`) ويرسله إلى `ai-service` (مع مهلة `120s` للخادم و`90s` لـ HTTP).
- في حال تعذّر الوصول للمنفذ `8001`، يعرض رسالة إرشادية واضحة دون كسر التطبيق.
- يحفظ رد رفيق في `ai_messages`، ويُضيف الحقائق الجديدة المستخرجة (`new_memories`) إلى `ai_memories` بعد منع التكرار، ويُحدّث `short_term_summary` و`last_message_at`.

#### ب) مسارات المدير (`AI HUB` تحت `/api/v1/admin/ai-hub`)
يُديرها [`AiHubController.php`](eventify-backend/app/Http/Controllers/Api/V1/Admin/AiHubController.php):

| المسار | الطريقة | الدالة | الوصف |
| :--- | :--- | :--- | :--- |
| `/api/v1/admin/ai-hub/providers` | `GET` | `index` | عرض إعدادات المزودين (مع إخفاء المفاتيح في `toPublicArray`) والمزود النشط. |
| `/api/v1/admin/ai-hub/providers` | `PUT` | `save` | حفظ الإعدادات وتعيين `is_default` في قاعدة البيانات ثم مزامنتها مع `ai-service`. |
| `/api/v1/admin/ai-hub/providers/{providerId}/models` | `POST` | `syncModels` | سحب النماذج الفعلية من المزود وتخزينها في `available_models`. |
| `/api/v1/admin/ai-hub/test` | `POST` | `testConnection` | اختبار الاتصال بالمفتاح أو الرابط المدخل. |
| `/api/v1/admin/ai-hub/documents` | `GET` | `listDocuments` | عرض وثائق قاعدة المعرفة المخزنة في `ai_knowledge_documents`. |
| `/api/v1/admin/ai-hub/documents` | `POST` | `uploadDocument` | رفع ملف (حتى `10 MB`) أو إنشاء نص معرفي وفهرسته في `ai-service` + حفظه في قاعدة البيانات. |
| `/api/v1/admin/ai-hub/documents/{document}` | `DELETE` | `deleteDocument` | حذف الوثيقة من فهرس `ai-service` ومن جدول `ai_knowledge_documents`. |

---

## 4. التشغيل والنشر (`Docker` أو محلياً)

يجمع ملف [`docker-compose.yml`](docker-compose.yml) أربع حاويات مترابطة:
- `mysql` (`mysql:8.0` على المنفذ `3306`)
- `ai-service` (على المنفذ `8001` ويتصل بـ `host.docker.internal:11434` للوصول إلى Ollama المحلي)
- `backend` (Laravel على المنفذ `8000` يعتمد على `mysql` و`ai-service` عبر `AI_SERVICE_URL=http://ai-service:8001`)
- `frontend` (React/Vite على المنفذ `5173`)

وللتشغيل المحلي المباشر بدون Docker:
1. تشغيل خادم **Ollama**: `ollama serve` (المنفذ `11434`).
2. تشغيل **خدمة البايثون**: `uvicorn main:app --host 127.0.0.1 --port 8001` من داخل `ai-service/`.
3. تشغيل **Laravel Backend**: `php artisan serve --host=127.0.0.1 --port=8000` من داخل `eventify-backend/`.
4. تشغيل **Frontend**: `npm run dev` من داخل `Frontend/` (المنفذ `5173`).
