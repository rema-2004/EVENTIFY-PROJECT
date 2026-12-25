import re
from typing import Optional

_TECH_TOPICS: list[dict] = [
    {
        "pattern": re.compile(r"(?:\bphp\b|\blaravel\b|لارافيل|لارافل|بي اتش بي)", re.I),
        "event_keywords": ("php", "laravel", "backend", "web"),
        "ar_title": "💻 **لغة PHP وإطار العمل Laravel**",
        "ar_body": (
            "**PHP** هي لغة برمجة خادومية (Backend) واسعة الانتشار لتطوير مواقع الإنترنت والتطبيقات الديناميكية وواجهات الـ API.\n\n"
            "• **أبرز استخداماتها:** بناء أنظمة إدارة المحتوى (مثل WordPress)، المتاجر الإلكترونية، وخدمات الويب المتصلة بقواعد بيانات مثل **MySQL**.\n"
            "• **إطار Laravel (وهو ما نستخدمه في خلفية EVENTIFY!):** يوفّر بنية MVC منظمة، توثيقاً وحماية جاهزة، ونظام Eloquent للتعامل مع قواعد البيانات بسرعة.\n"
            "• **كيف تبدأ؟** تعلّم أساسيات PHP (المتغيرات، الدوال، OOP) ثم SQL، وبعدها انتقل مباشرة إلى Laravel لبناء REST APIs احترافية."
        ),
        "en_title": "💻 **PHP & the Laravel Framework**",
        "en_body": (
            "**PHP** is a widely used server-side language designed for building dynamic web applications and REST APIs.\n\n"
            "• **Key Uses:** Backend services, database-driven sites with **MySQL/PostgreSQL**, and modern frameworks like **Laravel**.\n"
            "• **Getting Started:** Learn PHP syntax and OOP fundamentals, SQL basics, and then Laravel routing, migrations, and APIs."
        ),
    },
    {
        "pattern": re.compile(r"(?:\bpython\b|بايثون|بيثون)", re.I),
        "event_keywords": ("python", "ai", "data", "hackathon"),
        "ar_title": "🐍 **لغة Python (بايثون)**",
        "ar_body": (
            "**Python** لغة برمجة عالية المستوى تجمع بين بساطة القراءة والقوة الهائلة في المشاريع العلمية والعملية.\n\n"
            "• **أهم مجالاتها:** الذكاء الاصطناعي وتعلم الآلة (PyTorch, Scikit-learn, LangChain)، تحليل البيانات (Pandas, NumPy)، بناء الـ Backend بـ **FastAPI/Django**، والأتمتة والأمن السيبراني.\n"
            "• **كيف تبدأ؟** أتقن الأساسيات (القوائم، القواميس، الدوال، OOP) ثم اختر مساراً واحداً: AI أو الويب أو تحليل البيانات وطبّق بمشاريع عملية."
        ),
        "en_title": "🐍 **Python Programming Language**",
        "en_body": (
            "**Python** is a versatile, beginner-friendly language powering AI, data science, automation, and FastAPI/Django backends.\n\n"
            "• **Start With:** Core syntax, data structures, OOP, and libraries matching your goal (Pandas/PyTorch for AI, FastAPI for APIs)."
        ),
    },
    {
        "pattern": re.compile(r"(?:\breact\b|\bjavascript\b|\btypescript\b|\bnode\.?js\b|جافا\s*سكريبت|جافاسكربت|رياكت|تايب\s*سكريبت)", re.I),
        "event_keywords": ("react", "frontend", "javascript", "web"),
        "ar_title": "⚛️ **JavaScript وTypeScript ومكتبة React**",
        "ar_body": (
            "**JavaScript** هي لغة الويب الأساسية لتشغيل الواجهات التفاعلية، وتضيف **TypeScript** فحص الأنواع لتقليل الأخطاء في المشاريع الكبيرة.\n\n"
            "• **مكتبة React:** أشهر مكتبة لبناء واجهات المستخدم (UI) عبر مكونات قابلة لإعادة الاستخدام وإدارة الحالة (Hooks) وتُستخدم في واجهة EVENTIFY.\n"
            "• **كيف تبدأ؟** ابدأ بـ HTML/CSS ثم JavaScript الحديثة (ES6+, Fetch API, Promises) وبعدها React أو Node.js."
        ),
        "en_title": "⚛️ **JavaScript, TypeScript & React**",
        "en_body": (
            "**JavaScript/TypeScript** power interactive web interfaces, with **React** enabling modular component-based UIs and **Node.js** enabling backend servers."
        ),
    },
    {
        "pattern": re.compile(r"(?:\bsql\b|\bmysql\b|\bpostgres|قواعد\s*البيانات|قاعده\s*بيانات|داتابيز|ماي\s*اس\s*كيو)", re.I),
        "event_keywords": ("sql", "database", "backend", "laravel"),
        "ar_title": "🗄️ **قواعد البيانات ولغة SQL / MySQL**",
        "ar_body": (
            "**SQL** هي اللغة القياسية للاستعلام عن قواعد البيانات العلائقية وتخزين البيانات بشكل منظم وآمن (مثل **MySQL** و**PostgreSQL**).\n\n"
            "• **المفاهيم الأساسية:** الجداول (Tables)، المفاتيح الأساسية والأجنبية (PK/FK)، العلاقات (1:N و M:N)، أوامر `SELECT / JOIN / GROUP BY`، والفهرسة (Indexes) لتسريع البحث."
        ),
        "en_title": "🗄️ **Databases & SQL (MySQL / PostgreSQL)**",
        "en_body": (
            "**SQL** manages structured relational data across tables using primary/foreign keys, `JOIN` queries, normalization, and indexes."
        ),
    },
    {
        "pattern": re.compile(r"(?:\bhtml\b|\bcss\b|\bui/?ux\b|\bfigma\b|واجهات|تجربه\s*المستخدم|اتش\s*تي\s*ام\s*ال)", re.I),
        "event_keywords": ("react", "workshop", "design", "frontend"),
        "ar_title": "🎨 **تطوير الواجهات وتجربة المستخدم (HTML/CSS & UI/UX)**",
        "ar_body": (
            "• **HTML5** تبني هيكل الصفحة، و**CSS3 / Tailwind** تتحكم بالألوان، التخطيط المتجاوب (Flexbox/Grid)، والانيميشن.\n"
            "• **UI/UX & Figma:** يركز على تصميم رحلة مستخدم واضحة وسلسة، قابلية الاستخدام (Accessibility)، والنماذج الأولية التفاعلية."
        ),
        "en_title": "🎨 **Frontend Basics & UI/UX Design**",
        "en_body": "**HTML5 & CSS3** structure and style responsive layouts, while **Figma & UI/UX** focus on intuitive flows and visual hierarchy.",
    },
    {
        "pattern": re.compile(r"(?:\b(?:java|c\+\+|cpp|oop|خوارزم|هياكل\s*البيانات)\b|جافا|سي\s*بلس|البرمجه\s*الكينونيه|برمجه\s*شيئيه)", re.I),
        "event_keywords": ("coding", "contest", "algorithm", "solo"),
        "ar_title": "🧩 **Java وC++ وهياكل البيانات والخوارزميات**",
        "ar_body": (
            "• **C++ وJava:** لغتان أساسيتان لفهم البرمجة الكينونية (OOP)، إدارة الذاكرة، وحل مسائل البرمجة التنافسية (Problem Solving).\n"
            "• **هياكل البيانات والخوارزميات:** المصفوفات، المكدس والطابور، الأشجار والرسوم البيانية، البحث والترتيب، وتحليل التعقيد الزمني **Big-O** — وهي مفتاح مسابقات البرمجة!"
        ),
        "en_title": "🧩 **C++, Java & Data Structures / Algorithms**",
        "en_body": "**C++ & Java** build strong OOP and competitive-programming foundations alongside trees, graphs, sorting, and Big-O analysis.",
    },
    {
        "pattern": re.compile(r"(?:\b(?:docker|git|github|devops|ci/cd|api|rest|linux)\b|دوكر|جيت|لينكس|اي\s*بي\s*اي)", re.I),
        "event_keywords": ("web", "cloud", "backend", "workshop"),
        "ar_title": "🐳 **Git وDocker وREST APIs**",
        "ar_body": (
            "• **Git & GitHub:** لحفظ نسخ الكود والعمل الجماعي عبر الفروع (`branch`, `commit`, `pull request`).\n"
            "• **REST APIs:** طريقة تواصل الواجهة الأمامية مع الخادم عبر طلبات `GET / POST / PUT / DELETE` وصيغة `JSON`.\n"
            "• **Docker:** تغليف التطبيق وبيئته داخل حاويات (Containers) لتعمل بنفس الشكل على أي جهاز."
        ),
        "en_title": "🐳 **Git, Docker & REST APIs**",
        "en_body": "**Git** tracks collaborative code changes, **REST APIs** connect clients via HTTP/JSON, and **Docker** packages apps consistently.",
    },
    {
        "pattern": re.compile(r"(?:الذكاء\s*الاصطناعي|تعلم\s*الاله|علم\s*البيانات|machine\s*learning|\brag\b|\bllm\b|langchain|ذكاء\s*صناعي)", re.I),
        "event_keywords": ("ai", "hackathon", "ml", "rag"),
        "ar_title": "🤖 **الذكاء الاصطناعي وتعلم الآلة وأنظمة RAG**",
        "ar_body": (
            "• **تعلم الآلة (ML) والتعلم العميق:** تدريب نماذج تتعلم الأنماط من البيانات للتنبؤ أو التصنيف عبر Python وScikit-learn وPyTorch.\n"
            "• **النماذج اللغوية وRAG:** دمج قاعدة معرفة أو وثائق موثوقة مع النموذج اللغوي (مثل ما يفعله رفيق في EVENTIFY عبر LangChain) لتقديم إجابات دقيقة دون هلوسة."
        ),
        "en_title": "🤖 **AI, Machine Learning & RAG Systems**",
        "en_body": "**ML & Deep Learning** train predictive models with Python/PyTorch, while **RAG** grounds LLMs on verified domain knowledge.",
    },
    {
        "pattern": re.compile(r"(?:الامن\s*السيبراني|امن\s*سيبراني|شبكات|اختراق|cyber|security|networking|owasp|pentest)", re.I),
        "event_keywords": ("cyber", "security", "ctf", "network"),
        "ar_title": "🛡️ **الأمن السيبراني والشبكات (Cybersecurity)**",
        "ar_body": (
            "• يركّز على حماية الأنظمة والشبكات وتطبيقات الويب من الثغرات والاختراقات.\n"
            "• **أهم المسارات والأدوات:** أساسيات الشبكات (TCP/IP, DNS)، نظام Linux، ثغرات الويب (**OWASP Top 10**)، تحليل الحزم بـ Wireshark، واختبار الاختراق ومراقبة الأنظمة (SIEM)."
        ),
        "en_title": "🛡️ **Cybersecurity & Networking**",
        "en_body": "Focuses on defending systems and networks via TCP/IP fundamentals, Linux, OWASP Top 10 security, packet analysis, and pentesting.",
    },
    {
        "pattern": re.compile(r"(?:\bflutter\b|\bdart\b|تطبيقات\s*الهاتف|موبايل|هندسه\s*(?:البرمجيات|الكهرب|الميكانيك|المدني|الحاسوب|الصناعي))", re.I),
        "event_keywords": ("workshop", "course", "competition"),
        "ar_title": "📱 **تطوير الموبايل والتخصصات الهندسية**",
        "ar_body": (
            "• **تطوير الموبايل:** لبناء تطبيقات Android وiOS بقاعدة كود واحدة يُستخدم **Flutter & Dart** أو React Native.\n"
            "• **التخصصات الهندسية:** هندسة البرمجيات والحاسوب تركز على الأنظمة والـ Embedded/IoT، الكهربائية على الإلكترونيات وMATLAB/PLC، الميكانيكية على SolidWorks والروبوتات، والمدنية على AutoCAD وRevit والتحليل الإنشائي."
        ),
        "en_title": "📱 **Mobile Apps & Core Engineering Tracks**",
        "en_body": "**Flutter/Dart** targets cross-platform mobile apps, while engineering tracks span embedded systems/PLC, CAD/SolidWorks, and AutoCAD/Revit.",
    },
]


_COMPARISON_QUERY_RE = re.compile(
    r"(?:\bvs\.?\b|\bversus\b|difference\s+between|\bcompare\b|comparison|الفرق\s+بين|مقارنه|قارن\s+بين|ايهم\s+افضل)",
    re.I,
)


def match_tech_concept_reply(language: str, q_norm: str, platform_events: list[dict]) -> Optional[str]:
    """Return a clean, accurate explanation for common programming and engineering queries."""
    if _COMPARISON_QUERY_RE.search(q_norm):
        return None
    for topic in _TECH_TOPICS:
        if topic["pattern"].search(q_norm):
            ar = language == "ar"
            title = topic["ar_title"] if ar else topic["en_title"]
            body = topic["ar_body"] if ar else topic["en_body"]
            parts = [title, body]

            kws = topic["event_keywords"]
            related = [
                ev for ev in (platform_events or [])
                if any(k in f"{ev.get('title', '')} {ev.get('description', '')} {ev.get('requirements', '')}".lower() for k in kws)
            ]
            if related:
                links = "  •  ".join(
                    f"**[{ev.get('title')}](/app/opportunity?event={ev.get('slug')})**"
                    if ev.get("slug")
                    else f"**{ev.get('title')}**"
                    for ev in related[:2]
                )
                parts.append(
                    ("🚀 **فرص مرتبطة في EVENTIFY:** " + links)
                    if ar
                    else ("🚀 **Related on EVENTIFY:** " + links)
                )
            parts.append(
                "💬 تحب أمثلة عملية أو خريطة طريق لتعلّم هذا المجال؟"
                if ar
                else "💬 Want practical examples or a learning roadmap for this topic?"
            )
            return "\n\n".join(parts)
    return None


def match_entity_lookup_reply(
    language: str,
    raw_message: str,
    q_norm: str,
    student_context: Optional[dict],
    platform_events: list[dict],
    site_context: dict,
) -> Optional[str]:
    """Answer 'do you know / who is <name>?' accurately using EVENTIFY data or honest scope boundary."""
    m = re.search(
        r"(?:بتعرف|هل\s+تعرف|تعرف|من\s+هو|من\s+هي|مين\s+(?:هو|هي)?|do\s+you\s+know|who\s+is)\s+(.{2,60})$",
        q_norm,
        re.I,
    )
    if not m:
        return None
    target = re.sub(r"[؟?!.،\"']+", "", m.group(1)).strip()
    if not target or len(target) < 2:
        return None

    # First let tech concept matcher handle questions like "بتعرف لغة php؟"
    tech_hit = match_tech_concept_reply(language, target, platform_events)
    if tech_hit:
        return tech_hit

    ar = language == "ar"
    # Check logged-in student
    if student_context:
        s_name = _norm_check(student_context.get("name"))
        if s_name and (target in s_name or s_name in target):
            return (
                f"أهلاً **{student_context.get('name')}**! ✨ هذا اسم حسابك المسجّل حالياً في منصة **EVENTIFY**."
                if ar
                else f"Hey **{student_context.get('name')}**! ✨ That's your active student profile on **EVENTIFY**."
            )

    # Check organizations
    for org in site_context.get("organizations") or []:
        o_name = _norm_check(org.get("name"))
        if o_name and (target in o_name or o_name in target):
            slug = org.get("slug")
            link = f"**[{org.get('name')}](/app/organization/{slug})**" if slug else f"**{org.get('name')}**"
            return (
                f"🏢 نعم! {link} منظمة معتمدة داخل منصة **EVENTIFY** ({org.get('type') or 'جهة'} — {org.get('city') or ''})."
                if ar
                else f"🏢 Yes! {link} is a verified organization on **EVENTIFY**."
            )

    # Check events
    for ev in platform_events or []:
        e_title = _norm_check(ev.get("title"))
        if e_title and (target in e_title or e_title in target):
            slug = ev.get("slug")
            link = f"**[{ev.get('title')}](/app/opportunity?event={slug})**" if slug else f"**{ev.get('title')}**"
            return (
                f"🎯 نعم! {link} فعالية منشورة حالياً على **EVENTIFY** ({ev.get('location') or 'Online'})."
                if ar
                else f"🎯 Yes! {link} is an active opportunity on **EVENTIFY**."
            )

    # Check open teams & team leaders
    for team in site_context.get("teams") or []:
        t_name = _norm_check(team.get("name"))
        l_name = _norm_check(team.get("leader_name"))
        if (t_name and (target in t_name or t_name in target)) or (l_name and (target in l_name or l_name in target)):
            ev_part = (
                f" ضمن **[{team.get('event_title')}](/app/opportunity?event={team.get('event_slug')})**"
                if (team.get("event_title") and team.get("event_slug"))
                else ""
            )
            return (
                f"👥 نعم! الفريق **{team.get('name')}** مسجّل في **EVENTIFY**{ev_part} — ويمكنك استعراضه من **[صفحة الفرق](/app/teams)**."
                if ar
                else f"👥 Yes! Team **{team.get('name')}** is active on **EVENTIFY** — browse on **[Teams](/app/teams)**."
            )

    raw_m = re.search(
        r"(?:بتعرف|هل\s+تعرف|تعرف|من\s+هو|من\s+هي|مين\s+(?:هو|هي)?|do\s+you\s+know|who\s+is)\s+(.{2,60})$",
        str(raw_message or "").strip(),
        re.I,
    )
    display_target = re.sub(r"[؟?!.،\"']+", "", (raw_m.group(1) if raw_m else target)).strip()
    if ar:
        return "\n\n".join([
            f"🔍 بصراحة، لا تتوفر لديّ معلومات موثّقة عن «**{display_target}**» في قاعدة بياناتي.",
            "أنا **رفيق**، مساعد ذكي مخصّص لمنصة **EVENTIFY** — أملك وصولاً للفعاليات، الفرق، والمنظمات المعتمدة داخل المنصة، بالإضافة إلى شرح المجالات التقنية والهندسية.",
            "💡 إذا كان اسماً لمنظمة أو فريق أو فعالية على المنصة ولم يظهر، اكتب الاسم الكامل أو تصفّح **[استكشاف الفرص](/app/explore)** و**[صفحة الفرق](/app/teams)**!",
        ])
    return (
        f"🔍 I don't have verified records for **{display_target}**.\n\n"
        "I'm **Rafeeq**, built exclusively for **EVENTIFY** events, teams, organizations, and technical/engineering topics — "
        "check **[Explore](/app/explore)** or **[Teams](/app/teams)** if you're looking for someone inside an active event."
    )


def _norm_check(val: Optional[str]) -> str:
    t = re.sub(r"[\u064B-\u065F\u0670\u0640]", "", str(val or "").lower())
    t = re.sub(r"[أإآٱ]", "ا", t)
    return t.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي").strip()
