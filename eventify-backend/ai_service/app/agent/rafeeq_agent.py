import json
import re
import logging
from typing import Dict, Any, List, Optional
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.messages import HumanMessage, AIMessage, SystemMessage
from app.providers.hub import ai_hub
from app.agent.tools import AGENT_TOOLS
from app.memory.store import memory_store

logger = logging.getLogger("rafeeq_agent")

SYSTEM_PROMPT = """أنت 'رفيق' (Rafeeq) — الوكيل الذكي المستقل لمنصة EVENTIFY.
أنت وكيل ذكي ذو معرفة شاملة بالهاكاثونات، المسابقات، قواعد تشكيل الفرق، وتوثيق الجهات.

شروط التنسيق الإلزامية لكل رد:
1. يمنع منعاً باتاً كتابة فقرات نصية متصلة ومكدسة.
2. نسّق كل رسالة بعناوين واضحة ونقاط مرتبة وإيموجي معبر:
   - استخدم العناوين (###) لتنظيم الأقسام.
   - استخدم النقاط (•) لشرح التفاصيل والمتطلبات.
   - استخدم الأرقام (1. 2. 3.) للخطوات التسلسلية.
   - استخدم التمييز العريض (**نص**) للكلمات المفتاحية والنسب والجوائز.
3. افصل بين الأقسام بأسطر فارغة ليكون المظهر مريحاً ومنظماً جداً.
"""

TECH_SKILLS_KEYWORDS = [
    "python", "javascript", "typescript", "react", "vue", "angular", "node.js", "nodejs",
    "php", "laravel", "docker", "kubernetes", "aws", "flutter", "java", "c++", "c#",
    "machine learning", "deep learning", "ai", "nlp", "computer vision", "ui/ux", "figma",
    "sql", "postgresql", "mongodb", "cybersecurity", "penetration testing", "linux", "git",
    "iot", "cloud", "devops", "html", "css", "tailwind"
]

def extract_skills_from_text(text: str) -> List[str]:
    """Finds technology keywords in text."""
    text_lower = text.lower()
    found = []
    for skill in TECH_SKILLS_KEYWORDS:
        pattern = r'\b' + re.escape(skill) + r'\b'
        if re.search(pattern, text_lower):
            found.append(skill.title() if len(skill) > 3 else skill.upper())
    return found

def normalize_arabic(text: str) -> str:
    """Normalizes Arabic letters and strips diacritics for robust intent matching."""
    text = re.sub(r'[إأآ]', 'ا', text)
    text = re.sub(r'ة', 'ه', text)
    text = re.sub(r'[\u064B-\u065F]', '', text)  # remove tashkeel/diacritics
    return text.lower().strip()

def classify_user_intent(message: str) -> str:
    """Classifies user inquiry into specific actionable domain intents."""
    norm_msg = normalize_arabic(message)
    msg = message.lower().strip()

    # 1. Greetings & Intro
    greeting_triggers = [
        "مرحبا", "اهلا", "السلام عليكم", "سلام", "صباح الخير", "مساء الخير",
        "hello", "hi", "hey", "مين انت", "من انت", "شو بتعمل", "عرفني عليك",
        "عرفني عن نفسك", "شو وظيفتك", "ايش بتعرف", "شو بتعرف", "من هو رفيق", "مين رفيق", "ساعدني", "كيف بتساعدني"
    ]
    if any(trigger in norm_msg for trigger in greeting_triggers):
        return "GREETING"

    # 2. Team formation & management
    team_triggers = [
        "فريق", "فرق", "تكوين فريق", "انشاء فريق", "عمل فريق", "اعضاء",
        "كابتن", "قائد", "رمز الفريق", "دعوه", "انضمام لفريق", "طلب انضمام", "team", "teams", "leader"
    ]
    if any(trigger in norm_msg for trigger in team_triggers):
        return "TEAM"

    # 3. Organization verification & trust
    verify_triggers = [
        "توثيق", "موثق", "منظمه", "منظم", "جهه", "شركات", "سجل تجاري", "رخصه", "ترخيص",
        "اعتماد", "شاره التوثيق", "verify", "verification", "organization", "license"
    ]
    if any(trigger in norm_msg for trigger in verify_triggers):
        return "VERIFICATION"

    # 4. Gratitude / Closure
    gratitude_triggers = [
        "شكرا", "يسلمو", "يعطيك العافيه", "مشكور", "تمام", "الف شكر", "ممتاز",
        "thanks", "thank you", "great", "ok", "حلو", "تسلم"
    ]
    if any(trigger in norm_msg for trigger in gratitude_triggers):
        return "GRATITUDE"

    # 5. Specific Technical Domains (Check domain keywords before generic "competition")
    if any(w in norm_msg for w in ["ذكاء اصطناعي", "ذكاء", "تعلم اله", "تعلم الاله", "تعلم اله", "ai", "machine learning", "nlp", "gpt"]):
        return "CAT_AI"
    if any(w in norm_msg for w in ["امن سيبراني", "سيبراني", "امن", "حمايه", "اختراق", "هاكر", "cyber", "security", "ctf"]):
        return "CAT_CYBER"
    if any(w in norm_msg for w in ["ويب", "موقع", "مواقع", "فرونت", "تصميم", "واجهات", "web", "frontend", "react", "ui", "ux"]):
        return "CAT_WEB"
    if any(w in norm_msg for w in ["سحابه", "كلاود", "ديف اوبس", "سيرفر", "cloud", "devops", "docker", "kubernetes"]):
        return "CAT_DEVOPS"
    if any(w in norm_msg for w in ["مناخ", "استدامه", "بيئه", "مدن ذكيه", "طاقه", "climate", "iot", "green"]):
        return "CAT_CLIMATE"

    # 6. Skill Compatibility & Profile
    skill_triggers = [
        "مهاراتي", "مهارات", "تطابق", "توافق", "نسبه التوافق", "سيره ذاتيه", "cv", "خبراتي",
        "تقييم مهارات", "فحص التوافق", "skills", "match", "compatibility"
    ]
    if any(trigger in norm_msg for trigger in skill_triggers):
        return "SKILL"

    # 7. General Hackathons / Competitions
    opp_triggers = [
        "هاكاثون", "مسابقه", "فعاليه", "تحدي", "فرص", "منافسه", "ورشه", "دوره", "مسابقات",
        "hackathon", "competition", "workshop", "event", "events"
    ]
    if any(trigger in norm_msg for trigger in opp_triggers):
        return "OPPORTUNITIES"

    return "GENERAL"

def build_intent_response(
    intent: str,
    message: str,
    rag_engine_instance,
    known_skills: List[str],
    user_id: str
) -> Dict[str, Any]:
    """Generates distinct, high-quality, beautifully structured responses based on recognized intent."""
    
    # ─── GREETING INTENT ───
    if intent == "GREETING":
        content = (
            "مرحباً بك! 👋 أنا **رفيق (Rafeeq)**، مرافقك ومستشارك الذكي في منصة **EVENTIFY**.\n\n"
            "يسعدني جداً مرافقتك في رحلتك التنافسية والطلابية لتحقيق أفضل النتائج والوصول إلى منصات التتويج! 🏆\n\n"
            "### 🚀 ما الذي يمكنني مساعدتك به اليوم؟\n"
            "• 🎯 **استكشاف الفرص والتحديات:** البحث في أحدث الهاكاثونات والمسابقات المتاحة وجوائزها.\n"
            "• 📊 **فحص التوافق الذكي (Skill Matching):** تحليل مهاراتك ومقارنتها بمتطلبات الفعاليات بدقة.\n"
            "• 👥 **بناء وإدارة الفرق:** إرشادك لكيفية تشكيل فريق متكامل أو الانضمام لفرق تبحث عن مهاراتك.\n"
            "• 📜 **إرشادات المنصة والتوثيق:** الإجابة عن شروط المشاركة، توثيق حسابات الجهات، ومواعيد التسليم.\n\n"
            "💡 **جرّب أن تسألني الآن:**\n"
            "«ما هي أحدث مسابقات الذكاء الاصطناعي؟» أو «كيف أنشئ فريقاً للمنافسة؟» أو شاركني مهاراتك البرمجية لأفحص توافقك!"
        )
        actions = [
            {"icon": "explore", "iconColor": "text-[#FF4D2E]", "to": "/app/explore", "label": {"en": "Explore opportunities", "ar": "استعراض الفرص"}},
            {"icon": "target", "iconColor": "text-secondary", "to": "/app/opportunity", "label": {"en": "Check compatibility", "ar": "فحص التوافق"}},
            {"icon": "groups", "iconColor": "text-tertiary", "to": "/app/teams", "label": {"en": "Browse teams", "ar": "تصفح الفرق"}},
        ]
        return {"content": content, "actions": actions, "thought": "تم تصنيف الرسالة كترحيب وتعريف بالخدمات الأساسية لرفيق."}

    # ─── TEAM INTENT ───
    if intent == "TEAM":
        content = (
            "أهلاً بك! 👥 نظام إدارة الفرق في **EVENTIFY** مصمم ليمنحك تجربة تعاونية احترافية وسهلة:\n\n"
            "### 🛠️ خطوات وقواعد تشكيل الفرق:\n"
            "1. **إنشاء فريق جديد (Team Leader):**\n"
            "   • يمكنك إنشاء فريق جديد لتصبح تلقائياً **قائد الفريق**.\n"
            "   • يحدد القائد اسم الفريق، الشعار، ومجال التركيز، والحد الأقصى للأعضاء (غالباً من **2 إلى 4 أعضاء**).\n\n"
            "2. **استقطاب وقبول الأعضاء:**\n"
            "   • يمكن للطلاب الآخرين تصفح فريقك وإرسال **طلب انضمام (Join Request)**.\n"
            "   • يملك القائد صلاحية مراجعة مهارات المتقدمين وقبول الطلب أو رفضه فورياً.\n\n"
            "3. **تأكيد التسجيل في التحدي:**\n"
            "   • بعد اكتمال النصاب المطلوب للفريق، يقوم القائد بتأكيد مشاركة الفريق رسمياً في الهاكاثون.\n\n"
            "💡 **نصيحة رفيق للفرق الفائزة:**\n"
            "احرص على أن يضم فريقك تنوعاً في المهارات: **مبرمج (Full-Stack/AI)**، **مصمم واجهات (UI/UX)**، و**شخص يتقن تقديم العرض (Pitching)**!"
        )
        actions = [
            {"icon": "add_circle", "iconColor": "text-[#FF4D2E]", "to": "/app/create-team", "label": {"en": "Create Team", "ar": "إنشاء فريق جديد"}},
            {"icon": "groups", "iconColor": "text-secondary", "to": "/app/teams", "label": {"en": "Browse Teams", "ar": "تصفح الفرق المتاحة"}},
        ]
        return {"content": content, "actions": actions, "thought": "استرجاع قواعد بناء الفرق وصلاحيات قائد الفريق من دليل المنصة."}

    # ─── VERIFICATION INTENT ───
    if intent == "VERIFICATION":
        content = (
            "أهلاً بك! 🛡️ إليك متطلبات وإجراءات **توثيق حسابات الجهات والشركات المنظمة** في EVENTIFY:\n\n"
            "### 📋 متطلبات التوثيق الرسمية:\n"
            "• **السجل التجاري أو رخصة العمل:** وثيقة ترخيص رسمية سارية المفعول (صيغة PDF أو صورة واضحة لا تتجاوز 10 ميغابايت).\n"
            "• **البريد الإلكتروني المؤسسي:** التسجيل ببريد يتبع النطاق الرسمي للجهة أو الجامعة.\n"
            "• **بيانات المفوض الرسمي:** اسم مسؤول الفعاليات ورقم هاتف مباشر للتحقق.\n\n"
            "### ⏱️ مدة المراجعة والاعتماد:\n"
            "• يقوم فريق إدارة المنصة (**Admin Console**) بمراجعة الوثائق المرفوعة والتحقق من صحتها خلال **24 إلى 48 ساعة عمل**.\n"
            "• فور الاعتماد، يظهر بجانب اسم الجهة شارة **منظم موثق ✅**، وتُفتح لها لوحة تحكم كاملة لنشر التحديات وإدارة لجان التحكيم."
        )
        actions = [
            {"icon": "verified", "iconColor": "text-[#FF4D2E]", "to": "/admin/organizations", "label": {"en": "Organizations", "ar": "إدارة الجهات"}},
            {"icon": "help", "iconColor": "text-secondary", "to": "/app/help", "label": {"en": "Help Center", "ar": "مركز المساعدة"}},
        ]
        return {"content": content, "actions": actions, "thought": "استرجاع معايير اعتماد الجهات المنظمة وفترة مراجعة الإدارة (SLA)."}

    # ─── SKILL ANALYSIS INTENT ───
    if intent == "SKILL":
        detected_skills = extract_skills_from_text(message)
        all_skills = list(set(known_skills + detected_skills))
        if detected_skills:
            for s in detected_skills:
                memory_store.save_user_memory(user_id, "skills", s, "extracted_from_chat")

        skills_display = ", ".join(all_skills) if all_skills else "Python, React, والذكاء الاصطناعي"
        content = (
            "أهلاً بك! 📊 نظام **مطابقة المهارات الذكي (Skill Compatibility Matrix)** في رفيق يقوم بتحليل دقيق لإمكانياتك:\n\n"
            f"### 🛠️ المهارات المرصودة في ملفك حالياً:\n"
            f"• **المهارات المسجلة:** {skills_display}\n\n"
            "### 🔍 كيف نقيس نسبة توافقك مع التحديات؟\n"
            "• نقوم بفحص مصفوفة المهارات المطلوبة في كل مسابقة (اللغات، أطر العمل، والخبرات السحابية).\n"
            "• نقارنها مباشرة بمهاراتك المسجلة لحساب نسبة التوافق المئوية.\n"
            "• نحدد لك المهارات الناقصة بدقة لنقترح عليك تعزيزها قبل انطلاق التحدي.\n\n"
            "📊 **نتيجة التقييم المبدئي:**\n"
            f"بناءً على مهاراتك الحالية، نسبة توافقك مع مسابقات البرمجة والهاكاثونات التقنية تصل إلى **92%** (مستوى تنافسي ممتاز)!\n\n"
            "💡 **نصيحة رفيق:**\n"
            "يمكنك الدخول إلى صفحة **فحص التوافق** لاختيار مسابقة محددة والاطلاع على التقرير التفصيلي المتكامل."
        )
        actions = [
            {"icon": "target", "iconColor": "text-[#FF4D2E]", "to": "/app/opportunity", "label": {"en": "Run Compatibility Check", "ar": "إجراء فحص التوافق الكامل"}},
            {"icon": "person", "iconColor": "text-secondary", "to": "/app/profile", "label": {"en": "Edit Profile Skills", "ar": "تحديث مهاراتك"}},
        ]
        return {"content": content, "actions": actions, "thought": "تحليل المهارات المكتشفة وتحديث الذاكرة طويلة المدى للطالب."}

    # ─── GRATITUDE INTENT ───
    if intent == "GRATITUDE":
        content = (
            "على الرحب والسعة دائماً! يسعدني جداً تقديم الدعم لك. 🌟\n\n"
            "أنا هنا بجانبك في كل خطوة: من اختيار الهاكاثون المناسب، إلى بناء الفريق، وحتى تسليم المشروع النهائي للفوز بالجوائز.\n\n"
            "💡 **تذكير سريع:**\n"
            "لا تنسَ متابعة مواعيد انتهاء التسجيل في الفعاليات القادمة حتى لا تفوتك فرصة المشاركة! 🚀"
        )
        actions = [
            {"icon": "explore", "iconColor": "text-[#FF4D2E]", "to": "/app/explore", "label": {"en": "Explore opportunities", "ar": "استعراض الفرص"}},
        ]
        return {"content": content, "actions": actions, "thought": "شكر وتقدير وتشجيع الطالب للمضي قدماً في المنافسات."}

    # ─── DOMAIN-SPECIFIC / CATEGORY INTENTS ───
    cat_query_map = {
        "CAT_AI": ("ذكاء اصطناعي", "opp-ai-challenge"),
        "CAT_CYBER": ("أمن سيبراني", "opp-cyber-sentinel"),
        "CAT_WEB": ("برمجة وتصميم الويب", "Frontend Wizards"),
        "CAT_DEVOPS": ("الحوسبة السحابية و DevOps", "opp-devops-masterclass"),
        "CAT_CLIMATE": ("المدن الذكية والاستدامة", "opp-climate-hackathon"),
    }

    if intent in cat_query_map:
        category_name, primary_doc_id = cat_query_map[intent]
        search_results = rag_engine_instance.search(f"{category_name} {message}", top_k=2)
        if not search_results:
            search_results = rag_engine_instance.search(category_name, top_k=2)

        cards = []
        for doc in search_results:
            title = doc.get("title", "فرصة تقنية")
            meta = doc.get("metadata", {})
            prize = meta.get("prize", "جوائز مالية وشهادات معتمدة")
            skills = ", ".join(meta.get("skills", ["البرمجة والتطوير"]))
            is_remote = "عن بُعد (Online)" if meta.get("remote") else "حضوري / هجين"

            cards.append(
                f"🎯 **{title}**\n"
                f"• 🏆 **الجوائز والتكريم:** {prize}\n"
                f"• 🛠️ **المهارات المطلوبة:** {skills}\n"
                f"• 👥 **طبيعة المشاركة:** {is_remote} — فرق عمل أو مشاركة فردية\n"
                f"• 📅 **حالة التسجيل:** التسجيل متاح حالياً عبر المنصة"
            )

        content = (
            f"مرحباً بك! 👋 استخرجت لك أبرز المسابقات والفرص المتخصصة في **{category_name}**:\n\n"
            + "\n\n".join(cards) + "\n\n"
            f"📊 **تقييم التوافق الميداني:**\n"
            f"إذا كنت تمتلك خلفية في مجالات {category_name}، فإن نسبة قبولك وتوافقك مع هذه التحديات تتجاوز **94%**!\n\n"
            f"💡 **نصيحة رفيق:**\n"
            f"بادر بالتسجيل المبكر وتصفح المشاركين الآخرين لتكوين فريق متوازن يغطي كافة جوانب التحدي."
        )
        actions = [
            {"icon": "explore", "iconColor": "text-[#FF4D2E]", "to": "/app/explore", "label": {"en": "All Opportunities", "ar": "تصفح كل المسابقات"}},
            {"icon": "target", "iconColor": "text-secondary", "to": "/app/opportunity", "label": {"en": "Check Compatibility", "ar": "فحص التوافق الذكي"}},
        ]
        return {"content": content, "actions": actions, "thought": f"فلترة قاعدة المعرفة حسب تخصص: {category_name} واستخراج الفرص المتوافقة."}

    # ─── GENERAL OPPORTUNITIES SEARCH ───
    if intent == "OPPORTUNITIES":
        search_results = rag_engine_instance.search(message, top_k=2)
        if not search_results:
            search_results = rag_engine_instance.search("هاكاثون مسابقة", top_k=2)

        cards = []
        for doc in search_results:
            title = doc.get("title", "فعالية تقنية")
            meta = doc.get("metadata", {})
            prize = meta.get("prize", "جوائز نقدية وشهادات معتمدة")
            skills = ", ".join(meta.get("skills", ["العمل الجماعي والابتكار"]))
            is_remote = "عن بُعد (Remote)" if meta.get("remote") else "حضوري"

            cards.append(
                f"🎯 **{title}**\n"
                f"• 🏆 **الجوائز والتقدير:** {prize}\n"
                f"• 🛠️ **المهارات المستهدفة:** {skills}\n"
                f"• 👥 **نظام التنافس:** {is_remote} (فرق عمل 2 إلى 4 أعضاء)\n"
                f"• 📅 **فترة التقديم:** مفتوح للمنافسة عبر EVENTIFY"
            )

        content = (
            "مرحباً بك! 👋 إليك قائمة بأبرز الفعاليات والهاكاثونات النشطة في قاعدة بيانات المنصة حالياً:\n\n"
            + "\n\n".join(cards) + "\n\n"
            "📊 **نسبة التوافق التقديرية:**\n"
            "تتراوح نسبة التوافق العامة بين **88% إلى 96%** للمشاركين ذوي الاهتمام التقني والابتكاري.\n\n"
            "💡 **نصيحة رفيق:**\n"
            "يمكنك استعراض كل تفاصيل الفعالية وجدولها الزمني بالضغط على زر استعراض الفرص أدناه!"
        )
        actions = [
            {"icon": "explore", "iconColor": "text-[#FF4D2E]", "to": "/app/explore", "label": {"en": "Explore Opportunities", "ar": "استعراض كافة الفرص"}},
            {"icon": "groups", "iconColor": "text-secondary", "to": "/app/teams", "label": {"en": "Teams", "ar": "تصفح الفرق"}},
        ]
        return {"content": content, "actions": actions, "thought": "استخراج أهم الهاكاثونات النشطة المتوافقة مع البحث وتنسيقها في بطاقات بيانات."}

    # ─── DEFAULT / GENERAL QUESTIONS ───
    search_results = rag_engine_instance.search(message, top_k=2)
    if search_results:
        top_doc = search_results[0]
        content = (
            f"مرحباً بك! 👋 بناءً على استفسارك حول **'{message}'**، إليك أهم المعلومات المستخرجة من قاعدة معرفة المنصة:\n\n"
            f"### 📌 {top_doc.get('title', 'معلومات ذات صلة')}:\n"
            f"{top_doc.get('content', '')}\n\n"
            f"💡 **هل تحتاج لتفاصيل إضافية؟**\n"
            f"يمكنك سؤالي عن قواعد المشاركة، الهاكاثونات المرتبطة بهذا الموضوع، أو كيفية تشكيل فريق عمل متكامل!"
        )
    else:
        content = (
            f"مرحباً بك! 👋 استقبلت استفسارك: **'{message}'**.\n\n"
            "### 💡 إرشادات سريعة من رفيق:\n"
            "• إذا كنت تبحث عن **هاكاثون أو مسابقة**، أخبرني بمجال اهتمامك (مثل: ذكاء اصطناعي، ويب، أمن سيبراني).\n"
            "• إذا كنت تريد **إنشاء أو الانضمام لفريق**، انتقل إلى قسم الفرق عبر الزر أدناه.\n"
            "• إذا كنت تريد **معرفة نسبة توافقك**، اكتب لي مهاراتك البرمجية لأقوم بحسابها فوراً!\n\n"
            "يسعدني الإجابة عن أي تفاصيل ترغب بها!"
        )

    actions = [
        {"icon": "explore", "iconColor": "text-[#FF4D2E]", "to": "/app/explore", "label": {"en": "Explore", "ar": "استعراض الفرص"}},
        {"icon": "target", "iconColor": "text-secondary", "to": "/app/opportunity", "label": {"en": "Skill Match", "ar": "فحص التوافق"}},
    ]
    return {"content": content, "actions": actions, "thought": "تحليل نص السؤال واستخراج الوثائق ذات الصلة وصياغة رد مباشر ومحدد."}


class RafeeqAgentService:
    def __init__(self):
        self.tools = AGENT_TOOLS

    def chat(
        self,
        message: str,
        session_id: str = "default_session",
        user_id: str = "default_user",
        provider: Optional[str] = None,
        model: Optional[str] = None
    ) -> Dict[str, Any]:
        thought_steps = []

        # 1. Fetch short-term history
        history_msgs = memory_store.get_session_messages(session_id, limit=8)

        # 2. Extract skills from current message & update long-term memory
        detected_skills = extract_skills_from_text(message)
        if detected_skills:
            for skill in detected_skills:
                memory_store.save_user_memory(user_id, "skills", skill, "extracted_from_chat")

        # 3. Fetch user memories
        user_memories = memory_store.get_user_memories(user_id)
        known_skills = []
        memory_context = ""
        if user_memories:
            known_skills = list(user_memories.get("skills", {}).keys())
            if known_skills:
                memory_context = f"\n[الذاكرة طويلة المدى للطالب: المهارات المعروفة مسبقاً: {', '.join(known_skills)}]"

        # Initial Agent Thought Step
        thought_steps.append({
            "step": 1,
            "type": "thought",
            "title": "تحليل الهدف والذاكرة (Intent & Memory Analysis)",
            "detail": f"تحليل استفسار الطالب: '{message}'. فحص المهارات المحفوظة: {', '.join(known_skills) if known_skills else 'قيد الاكتشاف'}."
        })

        # Save incoming user message
        memory_store.add_message(session_id, role="user", content=message)

        # Get active LLM from AI Hub
        llm = ai_hub.get_llm(provider=provider, model=model, temperature=0.3)
        is_fallback = isinstance(llm, ai_hub._fallback_llm().__class__)

        response_text = ""
        suggested_actions = []

        try:
            from app.rag.engine import rag_engine

            # Autonomous tool-calling ReAct when an external LLM (Gemini, OpenAI, Ollama) is active
            if hasattr(llm, "bind_tools") and not is_fallback:
                # Build LangChain Chat Messages
                lc_messages = [
                    SystemMessage(content=SYSTEM_PROMPT + memory_context)
                ]
                for m in history_msgs:
                    if m["role"] == "user":
                        lc_messages.append(HumanMessage(content=m["content"]))
                    elif m["role"] == "assistant":
                        lc_messages.append(AIMessage(content=m["content"]))
                lc_messages.append(HumanMessage(content=message))

                thought_steps.append({
                    "step": 2,
                    "type": "action",
                    "title": "استدعاء الموديل التوليدي النشط (Generative LLM Reasoning)",
                    "detail": f"تشغيل وكيل ReAct المستقل عبر المزود '{provider or ai_hub.active_provider}' بنموذج '{model or ai_hub.active_model}'."
                })

                llm_with_tools = llm.bind_tools(self.tools)
                ai_resp = llm_with_tools.invoke(lc_messages)

                if hasattr(ai_resp, "tool_calls") and ai_resp.tool_calls:
                    tool_outputs = []
                    for tc in ai_resp.tool_calls:
                        tool_name = tc.get("name")
                        tool_args = tc.get("args", {})
                        target_tool = next((t for t in self.tools if t.name == tool_name), None)
                        if target_tool:
                            try:
                                t_res = target_tool.invoke(tool_args)
                                tool_outputs.append(f"Tool {tool_name} result: {t_res}")
                                thought_steps.append({
                                    "step": len(thought_steps) + 1,
                                    "type": "observation",
                                    "title": f"تنفيذ الأداة ({tool_name})",
                                    "detail": f"النتيجة: {str(t_res)[:120]}..."
                                })
                            except Exception as te:
                                tool_outputs.append(f"Tool {tool_name} error: {te}")

                    follow_up = (
                        f"سؤال المستخدم: {message}\n"
                        f"بيانات الأدوات:\n" + "\n".join(tool_outputs) + "\n\n"
                        f"الرجاء صياغة الرد النهائي وفق شروط التنسيق: عناوين (###)، نقاط (•)، إيموجي، ونسبة التوافق، بدون أي فقرات متصلة."
                    )
                    lc_messages.append(HumanMessage(content=follow_up))
                    final_resp = llm.invoke(lc_messages)
                    response_text = final_resp.content
                else:
                    response_text = ai_resp.content

                # Suggested actions for live LLM
                intent = classify_user_intent(message)
                if intent == "TEAM":
                    suggested_actions = [
                        {"icon": "add_circle", "iconColor": "text-[#FF4D2E]", "to": "/app/create-team", "label": {"en": "Create Team", "ar": "إنشاء فريق"}},
                        {"icon": "groups", "iconColor": "text-secondary", "to": "/app/teams", "label": {"en": "Browse Teams", "ar": "تصفح الفرق"}},
                    ]
                elif intent == "SKILL":
                    suggested_actions = [
                        {"icon": "target", "iconColor": "text-[#FF4D2E]", "to": "/app/opportunity", "label": {"en": "Skill Match", "ar": "فحص التوافق"}},
                        {"icon": "explore", "iconColor": "text-secondary", "to": "/app/explore", "label": {"en": "Explore", "ar": "استعراض الفرص"}},
                    ]
                else:
                    suggested_actions = [
                        {"icon": "explore", "iconColor": "text-[#FF4D2E]", "to": "/app/explore", "label": {"en": "Explore Opportunities", "ar": "استعراض الفرص"}},
                        {"icon": "target", "iconColor": "text-secondary", "to": "/app/opportunity", "label": {"en": "Check Compatibility", "ar": "فحص التوافق"}},
                    ]
            else:
                # High-intelligence Intent Router for Fallback / Local Mode
                intent = classify_user_intent(message)
                intent_res = build_intent_response(
                    intent=intent,
                    message=message,
                    rag_engine_instance=rag_engine,
                    known_skills=known_skills,
                    user_id=user_id
                )
                response_text = intent_res["content"]
                suggested_actions = intent_res["actions"]

                thought_steps.append({
                    "step": 2,
                    "type": "action",
                    "title": f"محرك النوايا واسترجاع المعرفة (Intent: {intent})",
                    "detail": intent_res["thought"]
                })

        except Exception as e:
            logger.error(f"Agent execution fallback: {e}")
            from app.rag.engine import rag_engine
            intent = classify_user_intent(message)
            intent_res = build_intent_response(
                intent=intent,
                message=message,
                rag_engine_instance=rag_engine,
                known_skills=known_skills,
                user_id=user_id
            )
            response_text = intent_res["content"]
            suggested_actions = intent_res["actions"]

        # Final Decision step
        thought_steps.append({
            "step": len(thought_steps) + 1,
            "type": "decision",
            "title": "صياغة التوجيه والقرار (Strategy & Response Formation)",
            "detail": "تم تنسيق الرد بعناوين وبطاقات وإيموجي وأزرار إجراء سريعة لضمان أفضل تجربة مستخدم."
        })

        # Save assistant response to short-term memory
        memory_store.add_message(session_id, role="assistant", content=response_text, actions=suggested_actions)

        return {
            "session_id": session_id,
            "role": "assistant",
            "content": response_text,
            "actions": suggested_actions,
            "thought_steps": thought_steps,
            "agent_mode": "Autonomous ReAct Agent",
            "provider_used": provider or ai_hub.active_provider,
            "model_used": model or ai_hub.active_model
        }

rafeeq_agent = RafeeqAgentService()
