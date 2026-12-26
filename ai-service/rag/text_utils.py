import re
from langchain_text_splitters import RecursiveCharacterTextSplitter

_ARABIC_DIACRITICS = re.compile(r"[\u064B-\u065F\u0670\u0640]")
_NON_WORD = re.compile(r"[^\w\u0600-\u06FF]+")
_ARABIC_CHAR = re.compile(r"[\u0600-\u06FF]")

_STOPWORDS = frozenset({
    # Arabic stopwords
    "في", "من", "الي", "علي", "عن", "مع", "هذا", "هذه", "ذلك", "تلك", "هنا", "هناك",
    "ما", "ماذا", "من", "متي", "كيف", "لماذا", "هل", "اين", "كم", "اي", "ايه",
    "هو", "هي", "هم", "هن", "انا", "نحن", "انت", "انتم", "ان", "انها", "انه",
    "او", "ثم", "بل", "لكن", "لا", "لم", "لن", "قد", "كان", "كانت", "يكون",
    "تكون", "يوجد", "توجد", "جدا", "كل", "بعض", "غير", "بين", "حتي", "منذ",
    "بدي", "ابي", "ابغي", "اريد", "عشان", "مشان", "لحتي", "جوا", "داخل", "تبع", "تبعي",
    "بقدر", "اقدر", "ممكن", "لازم", "شو", "ايش", "وش", "وين", "يلي", "اللي", "التي", "الذي",
    # English stopwords
    "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was",
    "one", "our", "out", "has", "have", "been", "with", "this", "that", "from", "they",
    "will", "would", "there", "their", "what", "which", "when", "where", "who", "how",
    "why", "want", "need", "like", "know", "about", "into", "your", "more", "some",
    "could", "should", "than", "then", "them", "these", "those", "very", "just", "any",
    "today", "now", "here",
})

# Bilingual concept aliases used only to expand search queries (improves cross-lingual recall)
_CONCEPT_EXPANSIONS: list[tuple[tuple[str, ...], tuple[str, ...]]] = [
    (("فريق", "فرق", "تيم", "مجموعه", "مجموعات", "صحاب", "اصحاب", "زملاء", "team", "teams", "group", "squad"),
     ("فريق", "فرق", "team", "teams", "انضمام")),
    (("قياده", "قائد", "نقل", "شواغر", "شاغر", "دعوه", "دعوات", "leader", "leadership", "transfer", "vacanc", "invit"),
     ("قياده", "شواغر", "دعوات", "leadership", "transfer", "vacancies", "invitations")),
    (("لحالي", "لوحدي", "فردي", "فرديا", "solo", "individual"),
     ("فردي", "فرديا", "solo", "تسجيل", "register")),
    (("تسجيل", "سجل", "تقديم", "قدم", "اقدم", "اشتراك", "شترك", "مشاركه", "شارك", "register", "apply", "signup", "participat"),
     ("تسجيل", "register", "apply", "تقديم", "مشاركه")),
    (("قوانين", "قانون", "اهليه", "رفض", "رُفض", "مرفوض", "فريقين", "مقعد", "مقاعد", "اعاده", "ارجع", "eligib", "reject", "reapply", "rules", "seat"),
     ("قوانين", "اهليه", "رفض", "مقاعد", "competition", "rules", "eligibility", "rejection", "reapply")),
    (("سيره", "ذاتيه", "cv", "resume"),
     ("سيره", "ذاتيه", "cv", "pdf", "upload")),
    (("باسوورد", "سر", "مرور", "password", "خصوصيه", "privacy", "حساب", "account", "ملف"),
     ("حساب", "ملف", "كلمه", "المرور", "password", "profile", "privacy")),
    (("مسابقه", "مسابقات", "هاكاثون", "تحدي", "تحديات", "منافسه", "hackathon", "competition", "contest", "challenge"),
     ("مسابقه", "هاكاثون", "competition", "hackathon")),
    (("ورشه", "ورش", "تدريب", "عملي", "workshop", "bootcamp"),
     ("ورشه", "workshop")),
    (("دوره", "دورات", "كورس", "كورسات", "course", "courses"),
     ("دوره", "course")),
    (("منظمه", "منظمات", "جهه", "جهات", "شركه", "شركات", "اعتماد", "توثيق", "شهاده", "شهادات", "organization", "verif", "certif"),
     ("منظمات", "توثيق", "organization", "verification", "certificates")),
    (("دعم", "تواصل", "مشكله", "مساعده", "بلاغ", "support", "contact", "help"),
     ("دعم", "تواصل", "contact", "support")),
    (("اختراق", "ثغره", "ثغرات", "حمايه", "امان", "امن", "سيبراني", "شبكات", "حزم", "hack", "hacking", "vulnerabilit", "packet", "wireshark", "owasp", "pentest", "cyber", "security", "network"),
     ("سيبراني", "شبكات", "اختراق", "cybersecurity", "owasp", "wireshark", "networking")),
    (("ذكاء", "اصطناعي", "علم البيانات", "علوم البيانات", "تحليل البيانات", "تعلم الاله", "تعلم الآلة", "نماذج", "وكلاء", "محادثه", "ai", "ml", "machine", "data science", "rag", "llm", "langchain", "python"),
     ("ذكاء", "اصطناعي", "ai", "machine", "learning", "data", "langchain", "rag")),
    (("ويب", "تطوير", "برمجيات", "واجهه", "واجهات", "مستخدم", "خادم", "قواعد البيانات", "حاويات", "سحابه", "web", "fullstack", "frontend", "backend", "react", "laravel", "docker", "database", "sql", "ui", "ux", "figma", "devops"),
     ("برمجيات", "ويب", "قواعد", "واجهات", "react", "laravel", "docker", "figma", "software", "devops")),
    (("هندسه", "تصميم", "اوتوكاد", "مدني", "ميكانيك", "كهرباء", "حاسوب", "مدمجه", "روبوت", "انشائي", "autocad", "revit", "solidworks", "embedded", "plc", "matlab", "pcb", "robotics"),
     ("هندسه", "تخصصات", "autocad", "revit", "solidworks", "embedded", "matlab", "robotics")),
    (("رفيق", "ايفينتيفاي", "eventify", "منصه", "موقع", "هدف"),
     ("eventify", "رفيق", "منصه", "platform")),
]


def normalize_text(text: str) -> str:
    """Normalize Arabic alef/teh/yeh forms and strip diacritics for bilingual matching."""
    cleaned = _ARABIC_DIACRITICS.sub("", str(text or "").lower())
    cleaned = re.sub(r"[أإآٱ]", "ا", cleaned)
    cleaned = cleaned.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    return cleaned


def _stem_token(tok: str) -> str:
    """Lightweight bilingual stemmer for Arabic and English words."""
    if _ARABIC_CHAR.search(tok):
        s = tok
        for prefix in ("وال", "بال", "كال", "فال", "ولل", "لل", "ال"):
            if s.startswith(prefix) and len(s) - len(prefix) >= 3:
                s = s[len(prefix):]
                break
        if len(s) >= 5 and s[0] in ("و", "ف", "ب", "ك", "ل"):
            s = s[1:]
        for suffix in ("ات", "ون", "ين", "يه", "ها", "هم", "هن", "كم", "نا"):
            if s.endswith(suffix) and len(s) - len(suffix) >= 3:
                s = s[: -len(suffix)]
                break
        return s

    s = tok
    if len(s) > 5 and s.endswith("ies"):
        return s[:-3] + "y"
    for suffix in ("ing", "tion", "ment", "ness", "ers", "ed", "es", "s"):
        if len(s) - len(suffix) >= 3 and s.endswith(suffix):
            return s[: -len(suffix)]
    return s


def tokenize(text: str, *, include_stems: bool = True) -> list[str]:
    norm = normalize_text(text)
    tokens: list[str] = []
    for tok in _NON_WORD.split(norm):
        if len(tok) <= 1 or tok in _STOPWORDS:
            continue
        tokens.append(tok)
        if include_stems:
            stem = _stem_token(tok)
            if stem and stem != tok and len(stem) >= 2 and stem not in _STOPWORDS:
                tokens.append(stem)
    return tokens


def expand_query_tokens(query: str) -> list[str]:
    """Tokenize query and attach lightweight bilingual concept synonyms."""
    base = tokenize(query)
    norm_q = normalize_text(query)
    seen = set(base)
    expanded = list(base)
    for triggers, additions in _CONCEPT_EXPANSIONS:
        if any((t in seen or (len(t) >= 4 and t in norm_q)) for t in triggers):
            for add in additions:
                add_norm = normalize_text(add)
                if add_norm not in seen:
                    expanded.append(add_norm)
                    seen.add(add_norm)
    return expanded


def chunk_text(text: str, chunk_size: int = 700, chunk_overlap: int = 100) -> list[str]:
    clean = str(text or "").strip()
    if not clean:
        return []
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=["\n\n", "\n", ". ", "، ", " "],
    )
    return [doc.strip() for doc in splitter.split_text(clean) if doc.strip()]


def select_language_text(text: str, ar: bool) -> str:
    paragraphs = [p.strip() for p in str(text or "").splitlines() if p.strip()]
    if not paragraphs:
        return str(text or "").strip()
    matched = [p for p in paragraphs if (bool(_ARABIC_CHAR.search(p)) if ar else not _ARABIC_CHAR.search(p))]
    return "\n\n".join(matched) if matched else str(text or "").strip()
