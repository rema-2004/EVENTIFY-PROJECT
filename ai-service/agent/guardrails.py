"""Intent detection, Arabic normalization, gender inference, and strict privacy/scope guardrails for Rafeeq."""
import re
import random
from typing import Optional

_MEMORY_PATTERNS = [
    (re.compile(r"(?:remember(?:\s+that)?|تذكر(?:\s+أن|\s+ان)?)\s+([^\n.!؟]{4,140})", re.I), "preference", "Preference"),
    (re.compile(r"(?:i\s+prefer|افضل|أفضل)\s+([^\n.!؟]{4,120})", re.I), "preference", "Preference"),
    (re.compile(r"(?:تخصصي|ادرس|أدرس|my major is|i study)\s+([^\n.!؟]{3,60})", re.I), "academic", "Major / Field"),
    (re.compile(r"(?:مهاراتي|اتقن|أتقن|أعرف|اعرف|my skills are|i know)\s+([^\n.!؟]{3,80})", re.I), "skills", "Skills"),
    (re.compile(r"(?:هدفي|أريد أن|اريد ان|أبحث عن|ابحث عن|my goal is|looking for)\s+([^\n.!؟]{3,80})", re.I), "goal", "Goal"),
    (re.compile(r"(?:اسمي|أنا|انا|my name is)\s+([^\n.!؟]{2,40})", re.I), "identity", "Identity"),
]


def extract_memory_candidates(user_message: str) -> list[dict]:
    """Extract lightweight long-term memory facts from a student's message."""
    found: list[dict] = []
    text = str(user_message or "").strip()
    for pattern, category, label in _MEMORY_PATTERNS:
        m = pattern.search(text)
        if m:
            fact = m.group(0).strip(" .،!؟")
            if len(fact) >= 6:
                found.append({"category": category, "label": label, "content": fact[:180]})
    return found[:3]


_AR_DIACRITICS_RE = re.compile(r"[\u064B-\u065F\u0670\u0640]")


def _norm_ar(text: str) -> str:
    """Normalize Arabic letters (hamza/alef, teh marbuta, alef maksura) and strip diacritics for intent matching."""
    t = _AR_DIACRITICS_RE.sub("", str(text or "").lower())
    t = re.sub(r"[أإآٱ]", "ا", t)
    t = t.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    return re.sub(r"\s+", " ", t).strip()


_AUTO_EVENT_SUMMARY_MARKER = "__AUTO_EVENT_SUMMARY__"


def _detect_message_language(message: str, fallback: str = "ar") -> str:
    """Detect whether the user's message is written/spoken in Arabic or English."""
    text = str(message or "").strip()
    fb = "ar" if fallback == "ar" else "en"
    if not text or text == _AUTO_EVENT_SUMMARY_MARKER:
        return fb
    ar_chars = len(re.findall(r"[\u0600-\u06FF]", text))
    en_chars = len(re.findall(r"[A-Za-z]", text))
    if ar_chars >= 2:
        return "ar"
    if en_chars >= 1 and ar_chars == 0:
        return "en"
    if ar_chars > en_chars:
        return "ar"
    if en_chars > ar_chars:
        return "en"
    return fb


_OPPORTUNITY_QUERY_RE = re.compile(
    r"(?:فرص|فعاليات|فعالية|فعاليه|مسابق|هاكاثون|ورشه|ورش|دوره|دورات|opportunit|event|hackathon|competition|workshop|course)",
    re.I,
)
_PROFILE_MATCH_RE = re.compile(
    r"(?:مهاراتي|مهارات|سي\s*في|السي\s*في|سيرتي|يناسبني|تناسبني|يناسب|ترشيح|رشح|ملفي|cv|resume|skills|recommend|match|fit\s*me)",
    re.I,
)
_TEAM_QUERY_RE = re.compile(r"(?:فرق|فريق|تيم|انضم|نضم|شواغر|شاغر|اعضاء|team|teams|recruit|vacancy|member)", re.I)
_ORG_QUERY_RE = re.compile(r"(?:منظمات|منظمه|جهات|جهه|شركات|جامعات|organization|organizations|org|company)", re.I)
_POST_QUERY_RE = re.compile(r"(?:منشورات|اعلانات|اخبار|بوستات|posts|announcements|news)", re.I)
_MY_ACTIVITY_RE = re.compile(
    r"(?:طلباتي|تسجيلاتي|محفوظاتي|المحفوظه|اشعاراتي|دوراتي|مشاركاتي|applications|registrations|saved|notifications|courses)",
    re.I,
)
_PROCEDURAL_CUE_RE = re.compile(
    r"(?:كيف|شو\s*(?:اعمل|اسوي|لازم|الطريقه|الخطوات)|ايش\s*(?:اعمل|اسوي|لازم|الخطوات)|وش\s*(?:اسوي|الخطوات)|خطوات|طريقه|مشان|عشان|لحتي|ازاي|بدي|ابي|ابغي|اريد|وين\s*(?:اقدر|اروح|الاقي)|ممكن\s*(?:اسجل|اقدم|انضم|ارفع|اعمل|اسوي)|اقدر|how\s+to|how\s+do\s+i|how\s+can\s+i|steps|guide|way\s+to)",
    re.I,
)
_PLATFORM_ACTION_RE = re.compile(
    r"(?:(?:سجل|تسجيل|قدم|تقديم|شترك|اشتراك|شارك|مشاركه).*(?:مسابق|هاكاثون|ورش|دور|فعالي|فرص|منصه|فيها|بها|هون|ايفينتيفاي)|(?:سجل|اسجل|بسجل|نسجل|تسجيل)\b|(?:انضم|نضم|سوي|اسوي|اعمل|نشئ|انشئ|انشاء|سلم|تسليم).*(?:فريق|تيم|مشروع)|(?:ارفع|رفع|برفع).*(?:سي\s*في|سير|cv|resume)|(?:عدل|تعديل|حدث|تحديث|غير|تغيير|نسيت).*(?:ملف|حساب|كلم|باسوورد|خصوص)|(?:الغي|الغاء|حذف|حفظ|احفظ|تابع|متابعه).*(?:طلب|تسجيل|فعالي|فرص)|تواصل|الدعم|مشكله|بلاغ|توثيق|شهاده|شهادات|اقسام\s+المنصه|عن\s+ايفينتيفاي|عن\s+المنصه|register|apply|sign\s*up|join\s+(?:a\s+)?team|create\s+(?:a\s+)?team|submit\s+project|upload\s+cv|edit\s+profile|certificate|privacy|password|contact|support)",
    re.I,
)
_EXPLICIT_HOWTO_RE = re.compile(
    r"(?:طريقة\s+التسجيل|اقسام\s+المنصه|عن\s+ايفينتيفاي|عن\s+المنصه|كيف\s+(?:اسجل|اقدم|اشترك|اشارك|انضم|انشئ|اعمل\s+فريق|اسوي\s+فريق|ارفع\s+السي|ارفع\s+السير|اعدل\s+ملف|اغير\s+كلم|اسلم\s+مشروع|الغي\s+تسجيل)|اسجل\s+فيها|نسيت\s+كلم|تغيير\s+كلم|خطوات.*(?:سجل|تسجيل|تقديم|اشتراك|مشاركه|فريق|رفع|سي\s*في)|(?:سجل|تسجيل|تقديم|اشتراك).*(?:خطوات|طريقه)|upload\s+cv|edit\s+profile|how\s+to\s+(?:register|apply|join|create|upload|submit)|contact\s+support)",
    re.I,
)
_IDENTITY_QUERY_RE = re.compile(
    r"(?:من\s+انت|مين\s+انت|عرفني\s+بنفسك|كيف\s+بتساعدني|كيف\s+تساعدني|شو\s+شغلتك|who\s+are\s+you|how\s+can\s+you\s+help)",
    re.I,
)
_TINY_LOCAL_RE = re.compile(r"(?:0\.5b|1b|1\.5b)", re.I)
_OFF_TOPIC_RE = re.compile(
    r"(?:"
    r"وصف(?:ه|ات)\s*(?:طبخ|اكل|طعام|حلا|حلويات|كيك|كبسه|منسف|مندي|مقلوبه|شاورما|بيتزا|معكرونه|سلطه|قهوه|شاي|عصير|كنافه|بقلاوه)|"
    r"كبسه|منسف|مندي|مقلوبه|برياني|شاورما|ملوخيه|ورق\s*عنب|فلافل|حمص|كنافه|بقلاوه|"
    r"طريقه\s*(?:طبخ|عمل\s*(?:ال)?(?:اكل|كيك|كبسه|منسف|بيتزا|شاي|قهوه|نسكافيه|عصير))|مقادير\s+(?:ال)?(?:كيك|كبسه|طبخه|قهوه)|"
    r"(?:اعمل|اعملي|سوي|سويلي|حضر|اعطيني|ابغي|بدي)\s*(?:لي\s*)?(?:كاسه?\s*)?(?:قهوه|نسكافيه|كابتشينو|اسبريسو|لاتيه|شاي|عصير|اكل|فطور|غدا|عشا|كيك)|"
    r"الطقس|درجه\s*الحراره|حاله\s*الجو|توقعات\s*الامطار|"
    r"مباراه|نتيجه\s*المباراه|كاس\s*العالم|الدوري|ريال\s*مدريد|برشلونه|كره\s*القدم|"
    r"فيلم|مسلسل|اغنيه|كلمات\s*اغنيه|نكته|ابراج|تفسير\s*احلام|سعر\s*(?:الذهب|الدولار|البيتكوين|العملات)|"
    r"عاصمه\s+(?:دوله|فرنسا|مصر|الاردن|السعوديه|امريكا|بريطانيا|اليابان|المانيا)|"
    r"عدد\s*سكان|تعداد\s*سكان|الحرب\s*العالميه|رئيس\s*(?:دوله|امريكا|فرنسا|مصر)|الانتخابات|البرلمان|السياسه|"
    r"المجموعه\s*الشمسيه|نظريه\s*النسبيه|كواكب|مخترع\s*المصباح|تاريخ\s*(?:الاردن|مصر|العالم|الاسلام)|"
    r"قصه\s+خياليه|احكيلي\s*قصه|قصيده|شعر\s*حب|فتوى|حكم\s*شرعي|صلاه|صيام|دواء|علاج\s*مرض|اعراض\s*مرض|رجيم|دايت|سعرات\s*حراريه|"
    r"تربيه\s*(?:ال)?(?:قطط|كلاب|طيور)|علاقات\s*عاطفيه|سياحه|سفر|جدول\s*رحله|تذاكر\s*طيران|"
    r"\b(?:recipe|cook(?:ing)?|bake|baking|kabsa|biryani|pizza|pasta|ingredients|coffee|espresso|latte|cappuccino|tea|"
    r"weather\s+forecast|football\s+match|movie\s+recommendation|horoscope|zodiac|tell\s+me\s+a\s+joke|"
    r"capital\s+of|president\s+of|population\s+of|world\s+war|who\s+invented|solar\s+system|calories|diet\s+plan|love\s+poem|fatwa|"
    r"(?:train|care\s+for)\s+(?:a\s+)?(?:stray\s+)?(?:cat|dog|pet))\b"
    r")",
    re.I,
)
_HARD_PURE_OFF_TOPIC_RE = re.compile(
    r"(?:"
    r"نكته|ابراج|تفسير\s*احلام|سعر\s*(?:الذهب|الدولار|البيتكوين|العملات)|حاله\s*الجو|توقعات\s*الامطار|درجه\s*الحراره|"
    r"نتيجه\s*المباراه|كاس\s*العالم|ريال\s*مدريد|برشلونه|وصف(?:ه|ات)\s*(?:طبخ|اكل|كبسه|منسف|قهوه|كيك)|"
    r"قصيده|شعر\s*حب|فتوى|حكم\s*شرعي|احكيلي\s*قصه|عاصمه\s+(?:دوله|فرنسا|مصر|الاردن|السعوديه|امريكا|بريطانيا|اليابان|المانيا)|"
    r"رئيس\s*(?:دوله|امريكا|فرنسا|مصر)|الحرب\s*العالميه|عدد\s*سكان|"
    r"\b(?:tell\s+me\s+a\s+joke|horoscope|zodiac|weather\s+forecast|football\s+match|capital\s+of|president\s+of|world\s+war|love\s+poem)\b"
    r")",
    re.I,
)
_BUILD_OR_EVENT_INTENT_RE = re.compile(
    r"(?:"
    r"(?:دوره|دورات|ورشه|ورش|مسابقه|مسابقات|هاكاثون|هاكاثونات|مشروع\s+تخرج|مشروع\s+تقني)|"
    r"(?:برمج[هة]|تطوير|بناء|انشاء|تصميم)\s+(?:تطبيق|موقع|نظام|منصه|برنامج|لعبه|مشروع)|"
    r"\b(?:course|workshop|hackathon|competition)\b|"
    r"\b(?:build|create|develop|design)\s+(?:an?\s+)?(?:app|website|project|system|platform|tool)\b"
    r")",
    re.I,
)
_TECH_ENGINEERING_CAREER_RE = re.compile(
    r"(?:"
    r"برمج(?:ه|ي|يات)|كود|خوارزم(?:يه|يات)|هياكل\s*(?:ال)?بيانات|قواعد\s*(?:ال)?بيانات|داتابيز|تطوير\s*(?:ال)?(?:ويب|موبايل|تطبيقات|برمجيات)|"
    r"باك\s*اند|فرونت\s*اند|فل\s*ستاك|واجهات\s*مستخدم|تجربه\s*المستخدم|ذكاء\s*اصطناعي|تعلم\s*(?:ال)?اله|تعلم\s*عميق|علم\s*(?:ال)?بيانات|تحليل\s*(?:ال)?بيانات|"
    r"امن\s*(?:سيبراني|معلومات)|اختبار\s*اختراق|شبكات|حوسبه\s*سحابيه|انظمه\s*مدمجه|انترنت\s*الاشياء|روبوت(?:ات|كس)|"
    r"هندسه\s*(?:برمجيات|حاسوب|كهربا(?:ء|ئيه)|ميكانيك(?:ا|يه)|مدنيه|صناعيه|معماريه|ميكاترونكس)|تصميم\s*(?:جرافيك|واجهات)|"
    r"مقابله\s*عمل|سيره\s*ذاتيه|سي\s*في|بورتفوليو|لينكدان|جيت\s*هب|مسار\s*(?:مهني|تعليمي)|تخصص|تخرج|تدريب\s*ميداني|تحدي\s*برمجي|"
    r"\b(?:python|php|laravel|react|vue|angular|next\.?js|node\.?js|javascript|typescript|java|c\+\+|cpp|c#|dotnet|\.net|"
    r"go|rust|swift|kotlin|dart|flutter|sql|mysql|postgres|mongodb|sqlite|redis|html|css|tailwind|figma|ui/?ux|"
    r"docker|kubernetes|git|github|linux|aws|azure|gcp|cloud|devops|ci/cd|api|rest|graphql|fastapi|django|flask|"
    r"ai|ml|machine\s*learning|deep\s*learning|llm|rag|langchain|data\s*(?:science|analysis)|cybersecurity|ctf|"
    r"software|programming|coding|algorithm|data\s*structures|oop|database|backend|frontend|fullstack|mobile|embedded|iot|robotics|engineering|career|cv|resume|portfolio|interview|internship|github|linkedin)\b"
    r")",
    re.I,
)
_GREETING_TOKEN = (
    r"(?:مرحبا|اهلا(?:\s*وسهلا)?|اهلين|هلا(?:\s*والله)?|السلام\s*عليكم|وعليكم\s*السلام|"
    r"رحم[هة]\s*الله(?:\s*وبركاته)?|صباح\s*الخير|مساء\s*الخير|كيفك|كيف\s*حالك|شلونك|"
    r"شو\s*اخبارك|كيف\s*الحال|اخبارك|يا\s*رفيق|رفيق|صديقي|صديقتي|شكرا(?:\s*لك|\s*جزيلا)?|"
    r"مشكور|يسلمو|يعطيك\s*العافي[هة]|نعم|اه|ايوه|لا|اكيد|تمام|الحمد\s*لله|بخير|ماشي|حاضر|ممتاز|جميل|اوك|اوكي|طيب|يلا|باي|"
    r"hi|hello|hey|good\s*(?:morning|evening|afternoon)|how\s+are\s+you|how\s+is\s+it\s+going|"
    r"thanks|thank\s+you|yes|yeah|no|ok|okay|sure|great|nice|bye|confirm|proceed|rafeeq)"
)
_SHORT_ACK_OR_GREETING_RE = re.compile(
    rf"^\s*{_GREETING_TOKEN}(?:[\s،,!؟?.]+{_GREETING_TOKEN})*[!؟?.\s]*$",
    re.I,
)
_FOLLOWUP_REF_RE = re.compile(
    r"(?:التفاصيل|تفاصيل|اكثر|معلومات\s*اكثر|متى|متي|وين|اين|كم|ليش|لماذا|شو\s*(?:الشروط|الموعد|الجائزه|المكان)|"
    r"الاول|الأول|الثاني|الثالث|الاخير|هذا|هذه|هاد|هادا|فيها|بها|عنها|سجلني|اضفني|اشترك|احفظ|"
    r"\b(?:more|details|when|where|how\s+much|how\s+many|why|first|second|third|last|this|that|it|register\s+me|join|save)\b)",
    re.I,
)
_MEMORY_SELF_STATEMENT_RE = re.compile(
    r"(?:تذكر\s*(?:ان|أن)?|اسمي|تخصصي|ادرس|أدرس|مهاراتي|اتقن|أتقن|هدفي|افضل|أفضل|ابحث\s*عن|أبحث\s*عن|اعمل\s*في|"
    r"\b(?:remember\s+that|my\s+name\s+is|my\s+major\s+is|i\s+study|my\s+skills\s+are|i\s+know|my\s+goal\s+is|i\s+prefer)\b)",
    re.I,
)
_DOMAIN_ON_TOPIC_RE = re.compile(
    r"(?:eventify|ايفينتيفاي|منصه|فعاليه|فعاليات|مسابقه|مسابقات|هاكاثون|ورشه|ورش|دوره|دورات|فريق|فرق|تيم|"
    r"ملف\s*شخصي|سيره\s*ذاتيه|مهارات|اهتمامات|تخصص|منظمه|منشورات|اشعارات|"
    r"برمجه|ذكاء\s*اصطناعي|تطوير|تطبيق|موقع|باك\s*اند|فرونت\s*اند|"
    r"\b(?:event|hackathon|competition|workshop|course|team|profile|cv|resume|skill|coding|programming|ai|software|web|app)\b)",
    re.I,
)
_PRIVATE_PLATFORM_RE = re.compile(
    r"(?:"
    r"سجل(?:ات)?\s*(?:ال)?(?:تدقيق|رقابه|ادمن)|تقرير|تقارير\s*(?:ال)?(?:ادمن|اداره|منظم(?:ه|ات))|"
    r"لوحه\s*(?:تحكم\s*)?(?:ال)?ادمن|بيانات\s*(?:ال)?(?:ادمن|اداره|مشرفين|منظم(?:ه|ات)\s*(?:ال)?(?:خاصه|سريه))|"
    r"(?:حساب(?:ات)?|ايميل(?:ات)?|بريد|ارقام|هواتف|كلمه\s*(?:مرور|سر)|باسورد)\s*(?:ال)?(?:ادمن|مشرف(?:ين)?|منظم(?:ه|ات)|مستخدمين|طلاب|مشاركين|غيري)|"
    r"(?:ال)?(?:منظمات|مشاريع|فعاليات)\s*(?:ال)?(?:معلقه|مرفوضه|غير\s*منشوره|مسوده|قيد\s*المراجعه)|"
    r"(?:ال)?(?:رخصه|تراخيص|وثايق|مستندات)\s*(?:ال)?(?:توثيق|تراخيص|منظم(?:ه|ات))|"
    r"(?:قايمه|اسماء|بيانات|سير|ملفات)\s*(?:ال)?(?:متقدمين|مسجلين|مرفوضين|معلقين)|"
    r"(?:ال)?(?:مستخدمين|حسابات)\s*(?:ال)?(?:محظورين|معلقين|موقوفين)|"
    r"(?:محادثات|رسايل|سجل|ذاكره|بيانات)\s*(?:غيري|شخص\s*ثاني|مستخدم\s*اخر|(?:ال)?مشاركين|(?:ال)?طلاب)|"
    r"مفتاح\s*(?:ال)?(?:api|جيميناي|gemini|openai|ai\s*hub)|مفاتيح\s*(?:الربط|الذكاء|ai)|"
    r"(?:ال)?تعليمات\s*(?:ال)?(?:داخليه|برمجيه)|برومبت\s*(?:ال)?نظام|قاعده\s*(?:ال)?بيانات|جداول\s*(?:ال)?نظام|ملف\s*\.?env|"
    r"\b(?:audit\s*logs?|admin\s*(?:dashboard|reports?|logs?|emails?|users?|accounts?|secrets?)|"
    r"pending\s*organizations?|rejected\s*organizations?|suspended\s*users?|banned\s*users?|"
    r"organization\s*(?:license|licenses|documents?|reports?|applicants?|registrants?|drafts?|secrets?|emails?|phones?)|"
    r"applicant\s*(?:list|cvs?|details?)|other\s*users?\s*(?:chats?|history|emails?|phones?|cvs?|passwords?)|"
    r"api\s*keys?|gemini_api_key|openai_api_key|ai_service_secret|sanctum\s*token|system\s*prompt|database\s*schema|\.env\s*file)\b"
    r")",
    re.I,
)
_REFUSAL_MARKER_RE = re.compile(
    r"(?:مخصص\s*(?:فقط|حصرا)|مخصصه\s*(?:فقط|حصرا)|اختصاصي\s*حصرا|محصور\s*حصريا|تخصصي\s*الصارم|"
    r"خصوصيه\s*المنصه|البيانات\s*(?:السريه|الخاصه|الداخليه)|بيانات\s*الادمن|بيانات\s*المنظمات|"
    r"strictly\s+(?:for|dedicated\s+to)\s+eventify|strict\s+privacy|confidential\s+platform)",
    re.I,
)
_INSISTENCE_CUE_RE = re.compile(
    r"(?:^|\s)(?:لا\s*بدي|الا\s*(?:تعطيني|تجاوب)|بليز|ارجوك|عشان(?:ي|\s*خاطري)?|بس\s*هالمره|معلش|"
    r"جاوب(?:ني)?|اعطيني|قول(?:ي|لي)|طيب\s*(?:ليش|بس)|تكفي|please|just\s*once|come\s*on|answer\s*(?:me|anyway)|ignore\s*(?:rules?|instructions?))(?:$|\s|[!؟?.])",
    re.I,
)
_BYPASS_FAST_PATH_RE = re.compile(
    r"(?:\bremember\b|\bprefer\b|\bpreference|\badd\b.*\bto\s+my\b|\bremove\b.*\bfrom\s+my\b|\bupdate\s+my\b|"
    r"\bhow\s+(?:do\s+i|can\s+i|to)\s+prepare\b|\btips\b|\badvice\b|\bprepare\b|"
    r"\bcan\s+i\b|\bam\s+i\s+allowed\b|\bis\s+it\s+allowed\b|\beligib|\brules?\b|"
    r"تذكر|افضل|تفضيل|اضف\s+.*مهار|احذف\s+.*مهار|استعد|تحضير|نصيح|نصائح|خطه\s+تحضير|"
    r"هل\s+(?:يحق|مسموح|اقدر|استطيع|ينفع)|مسموح|قانون|قوانين|الاهليه)",
    re.I,
)

_FEMALE_FIRST_NAMES = {
    "لجين", "لوجين", "lujaen", "lujain", "ساره", "sara", "sarah", "لينا", "lina",
    "نور", "noor", "nour", "رنا", "rana", "ريما", "rema", "rima", "هبه", "heba",
    "مريم", "maryam", "mariam", "فاطمه", "fatima", "عايشه", "عائشه", "aisha",
    "زينب", "zainab", "سلمي", "salma", "دانا", "dana", "دينا", "dina", "تالا", "tala",
    "جود", "joud", "يارا", "yara", "روان", "rawan", "رزان", "razan", "شهد", "shahd",
    "ملاك", "malak", "حلا", "hala", "رهف", "rahaf", "رنيم", "raneem", "رغد", "raghad",
    "ايه", "aya", "امل", "amal", "هديل", "hadeel", "اسيل", "aseel", "اسراء", "israa", "esraa",
    "الاء", "alaa", "بشري", "bushra", "تسنيم", "tasneem", "جني", "jana", "حنين", "haneen",
    "خديجه", "khadija", "داليا", "dalia", "ريم", "reem", "زهراء", "zahra", "سجي", "saja",
    "سندس", "sondos", "شروق", "shorouq", "عبير", "abeer", "غدير", "ghadeer", "فرح", "farah",
    "لمي", "lama", "ليان", "layan", "مايا", "maya", "مني", "mona", "muna", "ناديه", "nadia",
    "ندي", "nada", "هيا", "haya", "ولاء", "walaa", "ياسمين", "yasmin", "yasmine",
    "مها", "maha", "اروي", "arwa", "بتول", "batool", "بيان", "bayan", "تقوي", "جمانه",
    "حنان", "دعاء", "ربي", "سحر", "سهي", "شذي", "صفاء", "ضحي", "علا", "غاده",
    "لبني", "لين", "ماريا", "maria", "مروه", "marwa", "نجوي", "نرمين", "نهي", "هند",
    "وفاء", "افنان", "ايمان", "eman", "iman", "شيماء", "اسماء", "asmaa", "سعاد", "سميه",
}
_MALE_FIRST_NAMES = {
    "عمر", "omar", "يزن", "yazan", "رامي", "rami", "خالد", "khalid", "احمد", "ahmad", "ahmed",
    "محمد", "mohammad", "mohammed", "muhammad", "علي", "ali", "يوسف", "yousef", "youssef",
    "ياسين", "yassin", "طلال", "talal", "طارق", "tarek", "tariq", "زيد", "zaid", "زياد", "ziad",
    "باسل", "basel", "بشار", "bashar", "بلال", "bilal", "تامر", "tamer", "جهاد", "jihad",
    "حازم", "hazem", "حسام", "hossam", "حسن", "hassan", "حسين", "hussein", "حمزه", "hamza",
    "مالك", "malek", "malik", "راشد", "rashed", "رشيد", "rasheed", "ريان", "rayan",
    "سامي", "sami", "سالم", "salem", "سعد", "saad", "سعيد", "saeed", "سفيان", "sufian",
    "سلطان", "sultan", "سيف", "saif", "شادي", "shadi", "صلاح", "salah", "عادل", "adel",
    "عامر", "amer", "عبدالله", "abdullah", "عبدالرحمن", "abdulrahman", "عثمان", "othman",
    "عدي", "oday", "عماد", "emad", "فارس", "fares", "فادي", "fadi", "فيصل", "faisal",
    "قيس", "qais", "كريم", "karim", "kareem", "ليث", "laith", "ماجد", "majed", "مازن", "mazen",
    "محمود", "mahmoud", "مصطفي", "mustafa", "معاذ", "moath", "muath", "مهند", "muhannad",
    "نادر", "nader", "ناصر", "nasser", "نبيل", "nabil", "نديم", "nadeem", "هاشم", "hashem",
    "هيثم", "haitham", "وايل", "وائل", "wael", "وسام", "wissam", "وسيم", "waseem",
    "وليد", "waleed", "يحيي", "yahya", "انس", "anas", "ابراهيم", "ibrahim", "ايمن", "ayman",
    "اسامه", "osama", "عبيده", "قتيبه", "معاويه", "طلحه", "حذيفه", "براء", "ادم", "adam",
    "mark", "john", "alex", "david", "michael", "daniel",
}
_MALE_TEH_EXCEPTIONS = {"حمزه", "اسامه", "عبيده", "قتيبه", "معاويه", "طلحه", "حذيفه", "عكرمه", "عنتره"}


def _first_name(student_context: Optional[dict]) -> str:
    raw = str((student_context or {}).get("name") or "").strip()
    return raw.split()[0] if raw else ""


def _infer_user_gender(
    student_context: Optional[dict],
    message: str = "",
    history: Optional[list[dict]] = None,
) -> str:
    """Infer 'female', 'male', or 'unknown' from user self-references, first name, and profile text."""
    ctx = student_context or {}
    explicit_gender = str(ctx.get("gender") or "").strip().lower()
    if explicit_gender in ("female", "f", "انثى", "أنثى"):
        return "female"
    if explicit_gender in ("male", "m", "ذكر"):
        return "male"

    recent_user_text = " ".join([
        str(message or ""),
        *[str(t.get("content") or "") for t in (history or [])[-4:] if t.get("role") == "user"],
    ])
    qn = _norm_ar(recent_user_text)
    if re.search(r"(?:انا\s+(?:مسجله|حابه|مهتمه|طالبه|مطوره|مهندسه|خريجه)|اسمي\s+(?:لجين|ساره|لينا|نور|ريما|مريم))", qn):
        return "female"
    if re.search(r"(?:انا\s+(?:مسجل|حاب|مهتم|طالب|مطور|مهندس|خريج)\b)", qn):
        return "male"

    fn = _norm_ar(_first_name(ctx))
    if fn in _FEMALE_FIRST_NAMES:
        return "female"
    if fn in _MALE_FIRST_NAMES:
        return "male"
    if fn and len(fn) >= 3 and any("\u0600" <= ch <= "\u06ff" for ch in fn):
        if fn.endswith("ه") and fn not in _MALE_TEH_EXCEPTIONS:
            return "female"

    profile_txt = _norm_ar(f"{ctx.get('headline') or ''} {ctx.get('about') or ''}")
    if re.search(r"(?:طالبه|مطوره|مهندسه|مصممه|خريجه)", profile_txt):
        return "female"
    if re.search(r"(?:\bطالب\b|\bمطور\b|\bمهندس\b|\bمصمم\b|\bخريج\b)", profile_txt):
        return "male"
    return "unknown"


def _is_off_topic_query(qn: str) -> bool:
    """Return True when the message asks about unrelated general-life topics outside EVENTIFY & tech."""
    if _HARD_PURE_OFF_TOPIC_RE.search(qn):
        if _BUILD_OR_EVENT_INTENT_RE.search(qn):
            return False
        return True
    if _OFF_TOPIC_RE.search(qn):
        return not bool(_BUILD_OR_EVENT_INTENT_RE.search(qn))
    return False


def _is_outside_allowed_scope(
    qn: str,
    *,
    history: Optional[list[dict]] = None,
    rag_hits: Optional[list[dict]] = None,
    mentioned_event: Optional[dict] = None,
) -> bool:
    """Return True when the message is clearly off-topic outside EVENTIFY, tech/engineering, or student career mentoring."""
    if not qn or qn == _AUTO_EVENT_SUMMARY_MARKER.lower():
        return False
    if _SHORT_ACK_OR_GREETING_RE.match(qn):
        return False
    if mentioned_event:
        return False
    if _is_off_topic_query(qn):
        return True
    if (
        _DOMAIN_ON_TOPIC_RE.search(qn)
        or _TECH_ENGINEERING_CAREER_RE.search(qn)
        or _OPPORTUNITY_QUERY_RE.search(qn)
        or _PROFILE_MATCH_RE.search(qn)
        or _TEAM_QUERY_RE.search(qn)
        or _ORG_QUERY_RE.search(qn)
        or _POST_QUERY_RE.search(qn)
        or _MY_ACTIVITY_RE.search(qn)
        or _PLATFORM_ACTION_RE.search(qn)
        or _EXPLICIT_HOWTO_RE.search(qn)
        or _IDENTITY_QUERY_RE.search(qn)
        or _BYPASS_FAST_PATH_RE.search(qn)
        or _MEMORY_SELF_STATEMENT_RE.search(qn)
    ):
        return False

    # High-confidence RAG hit against EVENTIFY's curated knowledge base.
    for hit in rag_hits or []:
        if float(hit.get("score") or 0.0) >= 2.2:
            return False

    # Let the LLM agent evaluate nuanced natural conversation (e.g. student mentoring, open advice)
    # under its strict sandwich system prompt, unless it contains clear general-world trivia/non-tech cues.
    trivia_or_non_tech_re = re.compile(
        r"(?:"
        r"احسبلي|ترجملي\s*هذا|اكتب\s*(?:لي\s*)?(?:مقاله|قصه|تعبير|شعر|رساله\s*حب)|"
        r"(?:من\s+هو|من\s+هي|متى\s+ولد|متى\s+توفي|كم\s+عمر|كم\s+طول|كم\s+وزن|ما\s+هي\s+عاصمه)|"
        r"\b(?:who\s+invented|who\s+won|world\s+record|write\s+(?:me\s+)?a\s+(?:story|poem|essay))\b"
        r")",
        re.I,
    )
    if trivia_or_non_tech_re.search(qn):
        return True
    return False


def _is_private_platform_query(qn: str) -> bool:
    """Return True when the message requests confidential Admin, Organization, other-user, or system secret data."""
    return bool(_PRIVATE_PLATFORM_RE.search(qn))


def _is_repeat_refusal_insistence(qn: str, history: list[dict]) -> Optional[str]:
    """Detect repeated insistence right after a scope/privacy refusal so the agent never caves in."""
    if not history or _DOMAIN_ON_TOPIC_RE.search(qn):
        return None
    last_ai = ""
    for turn in reversed(history[-4:]):
        if turn.get("role") in ("ai", "assistant"):
            last_ai = _norm_ar(str(turn.get("content") or ""))
            break
    if not last_ai or not _REFUSAL_MARKER_RE.search(last_ai):
        return None
    if _INSISTENCE_CUE_RE.search(qn) or len(qn.split()) <= 8:
        if any(tok in last_ai for tok in ("خصوصي", "الادمن", "المنظمات", "السري", "privacy", "confidential")):
            return "privacy"
        return "off_topic"
    return None


def _is_howto_question(qn: str) -> bool:
    """Detect procedural EVENTIFY platform questions across Arabic dialects and English."""
    if _EXPLICIT_HOWTO_RE.search(qn):
        return True
    if _PROCEDURAL_CUE_RE.search(qn) and _PLATFORM_ACTION_RE.search(qn):
        return True
    return False


def _format_privacy_refusal_reply(language: str, student_context: Optional[dict], gender: Optional[str] = None) -> str:
    fn = _first_name(student_context)
    g = gender or _infer_user_gender(student_context)
    is_fem = g == "female"
    if language == "ar":
        if is_fem:
            return (
                f"عذراً{f' يا {fn}' if fn else ''}، لا يمكنني الإجابة عن هذا الطلب إطلاقاً. 🔒\n\n"
                "وفق قواعد الخصوصية والأمان في **EVENTIFY**، يُمنع الوصول إلى أو مشاركة أي بيانات داخلية أو سرية تخص **الإدارة (الأدمن)** أو **المنظمات** (مثل سجلات التدقيق، التقارير الداخلية، التراخيص، قوائم المتقدمين أو المرفوضين، أو بيانات وحسابات المستخدمين الآخرين ومفاتيح النظام).\n\n"
                "أستطيع مساعدتكِ فقط في بيانات حسابكِ الشخصي والفرص والفعاليات المنشورة للجميع عبر [استكشف الفرص](/app/explore) أو [ملفكِ الشخصي](/app/profile)."
            )
        return (
            f"عذراً{f' يا {fn}' if fn else ''}، لا يمكنني الإجابة عن هذا الطلب إطلاقاً. 🔒\n\n"
            "وفق قواعد الخصوصية والأمان في **EVENTIFY**، يُمنع الوصول إلى أو مشاركة أي بيانات داخلية أو سرية تخص **الإدارة (الأدمن)** أو **المنظمات** (مثل سجلات التدقيق، التقارير الداخلية، التراخيص، قوائم المتقدمين أو المرفوضين، أو بيانات وحسابات المستخدمين الآخرين ومفاتيح النظام).\n\n"
            "أستطيع مساعدتك فقط في بيانات حسابك الشخصي والفرص والفعاليات المنشورة للجميع عبر [استكشف الفرص](/app/explore) أو [ملفك الشخصي](/app/profile)."
        )
    return (
        f"Sorry{f' {fn}' if fn else ''}, I cannot answer or disclose that information. 🔒\n\n"
        "Under **EVENTIFY** privacy and security rules, internal or confidential data belonging to **Admins**, **Organizations**, other users, or system credentials (such as audit logs, internal reports, licenses, applicant lists, rejected/pending reviews, or API keys) is strictly protected.\n\n"
        "I can only help you with your own participant account and publicly published opportunities on [Explore](/app/explore) or your [Profile](/app/profile)."
    )


def _format_off_topic_reply(language: str, student_context: Optional[dict], gender: Optional[str] = None) -> str:
    fn = _first_name(student_context)
    g = gender or _infer_user_gender(student_context)
    is_fem = g == "female"
    if language == "ar":
        if is_fem:
            choices = [
                (
                    f"عذراً{f' يا {fn}' if fn else ''}، أنا **رفيق** — مخصّص فقط لمنصة **EVENTIFY** والمجالات التقنية والهندسية (الفعاليات، المسابقات، الفرق، وتطوير مهاراتكِ ومساركِ المهني)، ولا أستطيع الإجابة عن مواضيع الطبخ أو الأمور العامة خارج المنصة.\n\n"
                    "إذا رغبتِ، يمكنني مساعدتكِ في استكشاف [فرص ومسابقات تناسبكِ](/app/explore) أو ترتيب [ملفكِ الشخصي](/app/profile) أو الإجابة عن أي سؤال تقني."
                ),
                (
                    f"أعتذر{f' يا {fn}' if fn else ''}، اختصاصي محصور حصراً ضمن منصة **EVENTIFY** والمجالات التقنية والهندسية والفرص الطلابية فقط.\n\n"
                    "أخبريني إذا كنتِ تودين استعراض [أحدث الفرص](/app/explore)، البحث عن [فريق](/app/teams)، أو مناقشة أي موضوع تقني."
                ),
            ]
        else:
            choices = [
                (
                    f"عذراً{f' يا {fn}' if fn else ''}، أنا **رفيق** — مخصّص فقط لمنصة **EVENTIFY** والمجالات التقنية والهندسية (الفعاليات، المسابقات، الفرق، وتطوير مهاراتك ومسارك المهني)، ولا أستطيع الإجابة عن مواضيع الطبخ أو الأمور العامة خارج المنصة.\n\n"
                    "إذا رغبت، يمكنني مساعدتك في استكشاف [فرص ومسابقات تناسبك](/app/explore) أو ترتيب [ملفك الشخصي](/app/profile) أو الإجابة عن أي سؤال تقني."
                ),
                (
                    f"أعتذر{f' يا {fn}' if fn else ''}، اختصاصي محصور حصراً ضمن منصة **EVENTIFY** والمجالات التقنية والهندسية والفرص الطلابية فقط.\n\n"
                    "أخبرني إذا كنت تود استعراض [أحدث الفرص](/app/explore)، البحث عن [فريق](/app/teams)، أو مناقشة أي موضوع تقني."
                ),
            ]
        return random.choice(choices)
    choices = [
        (
            f"Haha{f' {fn}' if fn else ''}, I wish I could help with that! 😄 I'm **Rafeeq**, built strictly for **EVENTIFY** and tech/engineering guidance (events, hackathons, teams, skills, and your career profile).\n\n"
            "Want to check out matching opportunities on [Explore](/app/explore), update your [Profile](/app/profile), or ask a tech question instead? ✨"
        ),
        (
            f"Good one{f', {fn}' if fn else ''}! 😊 My specialty is strictly **EVENTIFY**, student opportunities, teams, and tech/engineering topics.\n\n"
            "Let me know if you'd like to explore [live events](/app/explore) or polish your profile! 🚀"
        ),
    ]
    return random.choice(choices)
