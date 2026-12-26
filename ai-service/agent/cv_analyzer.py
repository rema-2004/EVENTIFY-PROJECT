import asyncio
import json
import re
from typing import Any, Optional
from langchain_core.messages import HumanMessage, SystemMessage

from agent.rafeeq_agent import _detect_message_language, _norm_ar
from providers.hub import ProviderCallError, build_langchain_chat_model
from rag.loader import extract_text_from_bytes

MAJOR_LABELS = {
    "it": {"ar": "تكنولوجيا المعلومات والبرمجة", "en": "IT & Programming"},
    "engineering": {"ar": "الهندسة والتقنية", "en": "Engineering & Technology"},
    "data_ai": {"ar": "علوم البيانات والذكاء الاصطناعي", "en": "Data Science & AI"},
    "business": {"ar": "إدارة الأعمال والريادة", "en": "Business & Entrepreneurship"},
    "design": {"ar": "التصميم وتجربة المستخدم", "en": "Design & UX"},
    "other": {"ar": "أخرى", "en": "Other"},
}

CITY_LABELS = {
    "amman": {"ar": "عمّان", "en": "Amman"},
    "irbid": {"ar": "إربد", "en": "Irbid"},
    "zarqa": {"ar": "الزرقاء", "en": "Zarqa"},
    "balqa": {"ar": "البلقاء", "en": "Balqa"},
    "madaba": {"ar": "مأدبا", "en": "Madaba"},
    "karak": {"ar": "الكرك", "en": "Karak"},
    "tafilah": {"ar": "الطفيلة", "en": "Tafilah"},
    "maan": {"ar": "معان", "en": "Maan"},
    "aqaba": {"ar": "العقبة", "en": "Aqaba"},
    "jerash": {"ar": "جرش", "en": "Jerash"},
    "ajloun": {"ar": "عجلون", "en": "Ajloun"},
    "mafraq": {"ar": "المفرق", "en": "Mafraq"},
}

_CITY_ALIASES = {
    "amman": "amman", "عمان": "amman", "عمّان": "amman",
    "irbid": "irbid", "اربد": "irbid", "إربد": "irbid",
    "zarqa": "zarqa", "الزرقاء": "zarqa", "زرقاء": "zarqa",
    "balqa": "balqa", "البلقاء": "balqa", "بلقاء": "balqa", "salt": "balqa", "السلط": "balqa",
    "madaba": "madaba", "مادبا": "madaba", "مأدبا": "madaba",
    "karak": "karak", "الكرك": "karak", "كرك": "karak",
    "tafilah": "tafilah", "الطفيلة": "tafilah", "طفيلة": "tafilah", "طفيله": "tafilah",
    "maan": "maan", "معان": "maan",
    "aqaba": "aqaba", "العقبة": "aqaba", "عقبة": "aqaba", "عقبه": "aqaba",
    "jerash": "jerash", "جرش": "jerash",
    "ajloun": "ajloun", "عجلون": "ajloun",
    "mafraq": "mafraq", "المفرق": "mafraq", "مفرق": "mafraq",
}

_MAJOR_KEYWORDS = [
    ("data_ai", ("data science", "data engineering", "artificial intelligence", "machine learning", "deep learning", "computer vision", "nlp", "rag", "llm", "generative ai", "prompt engineering", "ذكاء اصطناعي", "علم البيانات", "علوم البيانات", "هندسة البيانات", "تحليل البيانات", "تعلم الالة", "تعلم الآلة", "بيانات")),
    ("it", ("computer science", "software engineering", "web development", "cybersecurity", "cyber security", "cloud computing", "devops", "qa", "quality assurance", "software testing", "networking", "systems analysis", "it", "programming", "developer", "fullstack", "backend", "frontend", "mobile development", "هندسة برمجيات", "علم الحاسوب", "علوم الحاسوب", "تكنولوجيا المعلومات", "امن سيبراني", "أمن سيبراني", "حوسبة سحابية", "تحليل نظم", "فحص برمجيات", "شبكات", "برمجة", "تطوير ويب", "تطوير تطبيقات")),
    ("engineering", ("electrical engineering", "mechanical engineering", "civil engineering", "industrial engineering", "biomedical engineering", "chemical engineering", "robotics", "iot", "embedded systems", "mechatronics", "computer engineering", "autocad", "solidworks", "هندسة حاسوب", "هندسة كهربائية", "هندسة ميكانيكية", "هندسة مدنية", "هندسة صناعية", "هندسة طبية", "ميكاترونكس", "أنظمة مدمجة", "انظمة مدمجة", "روبوتات", "هندسة")),
    ("design", ("ui/ux", "ux/ui", "graphic design", "product design", "motion graphics", "3d modeling", "figma", "adobe xd", "تصميم", "تجربة المستخدم", "واجهة المستخدم", "موشن جرافيك", "جرافيك")),
    ("business", ("business", "management", "project management", "product management", "marketing", "entrepreneurship", "finance", "accounting", "e-commerce", "supply chain", "economics", "ادارة اعمال", "إدارة أعمال", "إدارة مشاريع", "ادارة مشاريع", "تسويق", "ريادة", "محاسبة", "تجارة الكترونية")),
]

_TECH_SKILLS = [
    "Python", "JavaScript", "TypeScript", "React", "Next.js", "Vue", "Angular", "Node.js", "Express", "NestJS",
    "PHP", "Laravel", "Django", "FastAPI", "Flask", "Java", "Spring Boot", "C++", "C#", ".NET", "Go", "Rust",
    "Flutter", "Dart", "Swift", "Kotlin", "HTML", "CSS", "Tailwind CSS", "Bootstrap", "REST API", "GraphQL",
    "SQL", "MySQL", "PostgreSQL", "MongoDB", "SQLite", "Redis", "Firebase", "Supabase", "Docker", "Kubernetes",
    "Git", "GitHub", "CI/CD", "Linux", "AWS", "Azure", "GCP", "Machine Learning", "Deep Learning",
    "TensorFlow", "PyTorch", "Scikit-learn", "Pandas", "NumPy", "LangChain", "RAG", "NLP", "Computer Vision",
    "Prompt Engineering", "Arduino", "MATLAB", "AutoCAD", "SolidWorks", "ROS",
    "Cybersecurity", "Networking", "Figma", "UI/UX", "Power BI", "Tableau", "Excel", "Jira",
]


def _normalize_city(raw: Any) -> Optional[str]:
    if not raw:
        return None
    low = _norm_ar(str(raw))
    for k, v in _CITY_ALIASES.items():
        if _norm_ar(k) == low or _norm_ar(k) in low:
            return v
    return None


def _normalize_major(raw: Any) -> Optional[str]:
    if not raw:
        return None
    low = _norm_ar(str(raw))
    if low in MAJOR_LABELS:
        return low
    best_key: Optional[str] = None
    best_score = 0
    for key, cues in _MAJOR_KEYWORDS:
        score = 0
        for cue in cues:
            nc = _norm_ar(cue)
            if not nc:
                continue
            matched = bool(re.search(rf"(?<![a-z0-9]){re.escape(nc)}(?![a-z0-9])", low)) if (len(nc) <= 3 and nc.isascii()) else (nc in low)
            if matched:
                score += 2 if len(nc.split()) > 1 else 1
        if score > best_score:
            best_score = score
            best_key = key
    return best_key


def _clean_json_payload(raw_text: str) -> Optional[dict]:
    txt = str(raw_text or "").strip()
    if not txt:
        return None
    txt = re.sub(r"^```(?:json)?\s*|\s*```$", "", txt, flags=re.I | re.S).strip()
    m = re.search(r"\{.*\}", txt, flags=re.S)
    if not m:
        return None
    try:
        parsed = json.loads(m.group(0))
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def _unique_list(items: Any, limit: int = 20, max_len: int = 80) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for x in (items if isinstance(items, list) else []):
        s = str(x or "").strip()[:max_len]
        key = s.lower()
        if not s or key in seen:
            continue
        seen.add(key)
        out.append(s)
        if len(out) >= limit:
            break
    return out


def _heuristic_extract_cv(cv_text: str) -> dict[str, Any]:
    low = cv_text.lower()
    norm = _norm_ar(cv_text)
    skills = [s for s in _TECH_SKILLS if re.search(rf"(?<![a-z0-9]){re.escape(s.lower())}(?![a-z0-9])", low)]
    major = _normalize_major(cv_text)
    city = _normalize_city(cv_text)
    phone_m = re.search(r"(?:\+?\d[\d\s\-]{7,15}\d)", cv_text)
    phone = re.sub(r"[\s\-]", "", phone_m.group(0))[:15] if phone_m else None
    if phone and not re.match(r"^\+?[0-9]{8,15}$", phone):
        phone = None

    lines = [ln.strip() for ln in cv_text.splitlines() if ln.strip()]
    name = lines[0][:80] if lines and len(lines[0].split()) <= 5 and "@" not in lines[0] else ""
    headline = ""
    for ln in lines[1:8]:
        if 4 <= len(ln) <= 90 and "@" not in ln and not re.search(r"\d{4,}", ln):
            headline = ln
            break
    if not headline and major:
        headline = MAJOR_LABELS[major]["en"]

    location = f"{CITY_LABELS[city]['en']}, Jordan" if city else ""
    return {
        "name": name,
        "headline": headline,
        "major": major,
        "city": city,
        "location": location,
        "phone": phone,
        "about": "",
        "skills": _unique_list(skills, 20, 60),
        "interests": [],
        "experience": [],
        "projects": [],
        "courses": [],
    }


def _sanitize_extracted(raw: dict[str, Any], existing_profile: dict[str, Any]) -> dict[str, Any]:
    city = _normalize_city(raw.get("city") or raw.get("location")) or _normalize_city(existing_profile.get("city"))
    major = _normalize_major(raw.get("major") or raw.get("headline")) or _normalize_major(existing_profile.get("major"))

    loc = str(raw.get("location") or "").strip()[:150]
    if not loc and city:
        loc = f"{CITY_LABELS[city]['en']}, Jordan"
    if not loc:
        loc = str(existing_profile.get("location") or "").strip()[:150]

    phone_raw = re.sub(r"[\s\-()]", "", str(raw.get("phone") or ""))
    phone = phone_raw if re.match(r"^\+?[0-9]{8,15}$", phone_raw) else (existing_profile.get("phone") or None)

    exps = []
    for item in (raw.get("experience") or [])[:8]:
        if not isinstance(item, dict) or not str(item.get("title") or "").strip():
            continue
        exps.append({
            "title": str(item.get("title") or "").strip()[:150],
            "org": str(item.get("org") or item.get("organization") or "").strip()[:150],
            "period": str(item.get("period") or "").strip()[:100],
            "desc": str(item.get("desc") or item.get("description") or "").strip()[:500],
        })
    if not exps and isinstance(existing_profile.get("experience"), list):
        exps = existing_profile.get("experience")[:8]

    projects = []
    for item in (raw.get("projects") or [])[:8]:
        if not isinstance(item, dict) or not str(item.get("title") or "").strip():
            continue
        projects.append({
            "title": str(item.get("title") or "").strip()[:150],
            "context": str(item.get("context") or "").strip()[:100],
            "desc": str(item.get("desc") or item.get("description") or "").strip()[:500],
        })

    courses = []
    for item in (raw.get("courses") or [])[:8]:
        if not isinstance(item, dict) or not str(item.get("title") or "").strip():
            continue
        courses.append({
            "title": str(item.get("title") or "").strip()[:150],
            "provider": str(item.get("provider") or "").strip()[:120],
        })

    skills = _unique_list([*(raw.get("skills") or []), *(existing_profile.get("skills") or [])], 25, 80)
    interests = _unique_list([*(raw.get("interests") or []), *(existing_profile.get("interests") or [])], 15, 60)

    name = str(raw.get("name") or "").strip()[:150] or str(existing_profile.get("name") or "").strip()[:150]
    headline = str(raw.get("headline") or "").strip()[:150] or str(existing_profile.get("headline") or "").strip()[:150]
    about = str(raw.get("about") or "").strip()[:600] or str(existing_profile.get("about") or "").strip()[:600]

    return {
        "name": name,
        "headline": headline,
        "major": major,
        "city": city,
        "location": loc,
        "phone": phone,
        "about": about,
        "skills": skills,
        "interests": interests,
        "experience": exps,
        "projects": projects,
        "courses": courses,
    }


def compute_missing_fields(profile: dict[str, Any], language: str = "ar") -> list[dict[str, Any]]:
    ar = language == "ar"
    questions: list[dict[str, Any]] = []

    if not str(profile.get("headline") or "").strip():
        questions.append({
            "field": "headline",
            "label": "المسمى المهني / التخصص" if ar else "Professional Headline",
            "type": "text",
            "prompt": "ما هو مسماك المهني أو تخصصك الجامعي الحالي؟ (مثال: هندسة برمجيات / طالب ذكاء اصطناعي)" if ar else "What is your current study track or professional headline?",
        })
    if not (profile.get("skills") or []):
        questions.append({
            "field": "skills",
            "label": "المهارات" if ar else "Skills",
            "type": "tags",
            "prompt": "اذكر أهم مهاراتك والأدوات التي تتقنها (مثل Python, React, Figma) لنرشّح لك الفعاليات المناسبة." if ar else "What technical or creative skills do you have (e.g., Python, React, Figma)?",
        })
    if not profile.get("major"):
        questions.append({
            "field": "major",
            "label": "المجال / التخصص الرئيسي" if ar else "Primary Major",
            "type": "select",
            "prompt": "أي مجال من التخصصات التالية يعبّر عنك أكثر؟" if ar else "Which primary major category fits you best?",
            "options": [{"key": k, "label": v["ar" if ar else "en"]} for k, v in MAJOR_LABELS.items()],
        })
    if not profile.get("city"):
        questions.append({
            "field": "city",
            "label": "المدينة" if ar else "City",
            "type": "select",
            "prompt": "في أي مدينة تقيم حالياً؟ (لتنبيهك بالفعاليات الحضورية القريبة منك)" if ar else "Which city are you based in?",
            "options": [{"key": k, "label": v["ar" if ar else "en"]} for k, v in CITY_LABELS.items()],
        })
    if not str(profile.get("about") or "").strip():
        questions.append({
            "field": "about",
            "label": "نبذة تعريفية" if ar else "About / Bio",
            "type": "text",
            "prompt": "اكتب لي جملة أو جملتين عن نفسك وأهدافك في المسابقات أو التعلم." if ar else "Tell me 1–2 sentences about yourself and what you want to achieve on EVENTIFY.",
        })
    if not (profile.get("interests") or []):
        questions.append({
            "field": "interests",
            "label": "الاهتمامات" if ar else "Interests",
            "type": "tags",
            "prompt": "ما هي المجالات التي تهمّك أكثر؟ (مثل: الهاكاثونات، الذكاء الاصطناعي، الأمن السيبراني، تطوير الويب)" if ar else "Which areas interest you most (e.g., Hackathons, AI, Cybersecurity, Web Dev)?",
        })
    return questions


def _build_rafeeq_gap_greeting(extracted: dict[str, Any], questions: list[dict[str, Any]], language: str) -> str:
    ar = language == "ar"
    found_parts: list[str] = []
    if extracted.get("headline"):
        found_parts.append(f"{'المسمى المهني' if ar else 'Headline'}: {extracted['headline']}")
    if extracted.get("skills"):
        top_skills = "، ".join(extracted["skills"][:6]) if ar else ", ".join(extracted["skills"][:6])
        found_parts.append(f"{'المهارات' if ar else 'Skills'}: {top_skills}")
    if extracted.get("experience"):
        found_parts.append(f"{len(extracted['experience'])} {'خبرات' if ar else 'experience entries'}")
    if extracted.get("projects"):
        found_parts.append(f"{len(extracted['projects'])} {'مشاريع' if ar else 'projects'}")

    if not questions:
        if ar:
            return f"ممتاز! 🎉 قرأت سيرتك الذاتية وعبّأت ملفك بالكامل تلقائياً ({' | '.join(found_parts)}). ملفك جاهز بنسبة ممتازة!"
        return f"Awesome! 🎉 I analyzed your CV and auto-filled your entire profile ({' | '.join(found_parts)}). Everything looks complete!"

    missing_names = ("، ".join(q["label"] for q in questions[:4])) if ar else (", ".join(q["label"] for q in questions[:4]))
    first_prompt = questions[0]["prompt"]
    if ar:
        intro = (
            f"رائع! ✨ حلّلت سيرتك الذاتية وعبّأت بياناتك تلقائياً في النظام"
            + (f" ({' | '.join(found_parts)})" if found_parts else "")
            + "."
        )
        return f"{intro}\n\nلاحظت إن هذه المعلومات غير موجودة في الـ CV: **{missing_names}**.\n💬 {first_prompt}"
    intro = (
        f"Nice! ✨ I analyzed your CV and auto-filled your profile"
        + (f" ({' | '.join(found_parts)})" if found_parts else "")
        + "."
    )
    return f"{intro}\n\nI noticed a few details weren't in your CV: **{missing_names}**.\n💬 {first_prompt}"


async def _gemini_json_generate(
    *,
    api_key: str,
    model_candidates: list[str],
    contents: Any,
    timeout_s: float = 24.0,
) -> Optional[dict[str, Any]]:
    """Call Gemini with strict JSON output and zero thinking budget for fast CV parsing."""
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key.strip(), http_options={"api_version": "v1beta"})
    for m_name in dict.fromkeys(m for m in model_candidates if m):
        for use_thinking_zero in (True, False):
            try:
                cfg_kwargs: dict[str, Any] = {
                    "response_mime_type": "application/json",
                    "temperature": 0.1,
                }
                if use_thinking_zero:
                    cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
                resp = await asyncio.wait_for(
                    client.aio.models.generate_content(
                        model=m_name,
                        contents=contents,
                        config=types.GenerateContentConfig(**cfg_kwargs),
                    ),
                    timeout=timeout_s,
                )
                parsed = _clean_json_payload(str(getattr(resp, "text", "") or ""))
                if parsed is not None:
                    return parsed
                break
            except Exception as exc:
                err_low = str(exc).lower()
                if use_thinking_zero and ("thinking" in err_low or "invalid" in err_low or "unsupported" in err_low):
                    continue
                break
    return None


async def analyze_cv_and_gaps(
    *,
    file_bytes: bytes,
    filename: str,
    existing_profile: Optional[dict[str, Any]],
    language: str,
    hub_store: Any,
    provider: Optional[dict] = None,
) -> dict[str, Any]:
    existing = existing_profile or {}
    cv_text = extract_text_from_bytes(filename or "cv.pdf", file_bytes).strip()
    raw_extracted: Optional[dict[str, Any]] = None
    used_ai = False
    primary = provider or (hub_store.get_provider() if hub_store else None)
    candidates = [primary, *(hub_store.get_failover_candidates(primary) if (primary and hub_store) else [])] if primary else []

    schema_instructions = (
        "Extract structured student profile data ONLY from the CV provided. Return strict JSON with NO markdown or extra text.\n"
        "Use null or [] if a field is truly absent in the CV (never invent city, major, or facts not present).\n"
        "Allowed `major` keys: 'it', 'engineering', 'data_ai', 'business', 'design', 'other', or null.\n"
        "Allowed `city` keys (Jordan cities only): 'amman', 'irbid', 'zarqa', 'balqa', 'madaba', 'karak', 'tafilah', 'maan', 'aqaba', 'jerash', 'ajloun', 'mafraq', or null.\n"
        "JSON schema:\n"
        "{\n"
        '  "name": string|null,\n'
        '  "headline": string|null,\n'
        '  "major": string|null,\n'
        '  "city": string|null,\n'
        '  "location": string|null,\n'
        '  "phone": string|null,\n'
        '  "about": string|null (max 2-3 sentences summary if CV mentions summary/objective/bio, else null),\n'
        '  "skills": [string],\n'
        '  "interests": [string],\n'
        '  "experience": [{"title": string, "org": string, "period": string, "desc": string}],\n'
        '  "projects": [{"title": string, "context": string, "desc": string}],\n'
        '  "courses": [{"title": string, "provider": string}]\n'
        "}"
    )

    lower_name = str(filename or "").lower()
    multimodal_mime: Optional[str] = None
    if len(cv_text) < 80 and file_bytes:
        if lower_name.endswith(".pdf"):
            multimodal_mime = "application/pdf"
        elif lower_name.endswith(".png"):
            multimodal_mime = "image/png"
        elif lower_name.endswith((".jpg", ".jpeg")):
            multimodal_mime = "image/jpeg"
        elif lower_name.endswith(".webp"):
            multimodal_mime = "image/webp"

    if multimodal_mime:
        gemini_cand = next((c for c in candidates if c.get("id") == "gemini" and c.get("key") and "•" not in str(c.get("key"))), None)
        if not gemini_cand and hub_store:
            gemini_cand = next((p for p in hub_store.state.get("providers", []) if p.get("id") == "gemini" and p.get("key") and "•" not in str(p.get("key"))), None)
        if gemini_cand:
            try:
                from google.genai import types

                parsed = await _gemini_json_generate(
                    api_key=str(gemini_cand["key"]),
                    model_candidates=[str(gemini_cand.get("model") or "gemini-flash-lite-latest"), "gemini-flash-latest"],
                    contents=[types.Part.from_bytes(data=file_bytes, mime_type=multimodal_mime), schema_instructions],
                    timeout_s=26.0,
                )
                if parsed is not None:
                    raw_extracted = parsed
                    used_ai = True
            except Exception:
                pass

    if len(cv_text) < 20 and raw_extracted is None:
        questions = compute_missing_fields(existing, language)
        return {
            "ok": False,
            "extracted_text_chars": 0,
            "extracted": _sanitize_extracted({}, existing),
            "missing_fields": [q["field"] for q in questions],
            "questions": questions,
            "rafeeq_message": (
                "لم أتمكن من قراءة نص من هذا الملف (قد يكون صورة ممسوحة ضوئياً). يمكنك كتابة بياناتك أو الإجابة على أسئلتي مباشرة لإكمال ملفك!"
                if language == "ar"
                else "I couldn't extract readable text from this file (it may be a scanned image). Feel free to answer my quick questions below so I can fill your profile!"
            ),
            "used_ai": False,
        }

    extract_prompt = schema_instructions + "\n\nCV TEXT:\n" + cv_text[:5500]

    for cand in ([] if raw_extracted is not None else candidates):
        try:
            if cand.get("id") == "gemini" and cand.get("key") and "•" not in str(cand.get("key")):
                parsed = await _gemini_json_generate(
                    api_key=str(cand["key"]),
                    model_candidates=[str(cand.get("model") or "gemini-flash-lite-latest"), "gemini-flash-latest"],
                    contents=extract_prompt,
                    timeout_s=22.0,
                )
                if parsed is not None:
                    raw_extracted = parsed
                    used_ai = True
                    break
            llm = build_langchain_chat_model(cand)
            msg = await asyncio.wait_for(
                llm.ainvoke([
                    SystemMessage(content="You are an accurate CV parser for EVENTIFY. Output valid JSON only."),
                    HumanMessage(content=extract_prompt),
                ]),
                timeout=30.0,
            )
            content = getattr(msg, "content", "")
            if isinstance(content, list):
                content = "".join(p.get("text", "") if isinstance(p, dict) else str(p) for p in content)
            parsed = _clean_json_payload(str(content))
            if parsed is not None:
                raw_extracted = parsed
                used_ai = True
                break
        except (ProviderCallError, Exception):
            continue

    heuristic = _heuristic_extract_cv(cv_text)
    if raw_extracted is None:
        raw_extracted = heuristic
    else:
        for k in ("skills", "phone", "city", "major", "headline", "name"):
            if not raw_extracted.get(k) and heuristic.get(k):
                raw_extracted[k] = heuristic[k]

    sanitized = _sanitize_extracted(raw_extracted, existing)
    questions = compute_missing_fields(sanitized, language)
    greeting = _build_rafeeq_gap_greeting(sanitized, questions, language)

    return {
        "ok": True,
        "extracted_text_chars": len(cv_text),
        "extracted": sanitized,
        "missing_fields": [q["field"] for q in questions],
        "questions": questions,
        "rafeeq_message": greeting,
        "used_ai": used_ai,
    }


def _heuristic_parse_gap_reply(message: str, missing_fields: list[str], current_profile: dict[str, Any]) -> dict[str, Any]:
    updates: dict[str, Any] = {}
    city = _normalize_city(message)
    if city:
        updates["city"] = city
        if not current_profile.get("location"):
            updates["location"] = f"{CITY_LABELS[city]['en']}, Jordan"

    major = _normalize_major(message)
    if major:
        updates["major"] = major

    techs = [s for s in _TECH_SKILLS if re.search(rf"(?<![a-z0-9]){re.escape(s.lower())}(?![a-z0-9])", message.lower())]
    if techs:
        updates["skills"] = _unique_list([*(current_profile.get("skills") or []), *techs], 25, 80)

    if len(missing_fields) == 1:
        only = missing_fields[0]
        clean = message.strip()
        if only == "headline" and clean and not updates.get("headline"):
            updates["headline"] = clean[:150]
        elif only == "about" and clean and not updates.get("about"):
            updates["about"] = clean[:600]
        elif only == "interests" and clean and not updates.get("interests"):
            parts = [p.strip() for p in re.split(r"[,،\n]+|(?:\s+و\s+|\s+and\s+)", clean) if p.strip()]
            updates["interests"] = _unique_list([*(current_profile.get("interests") or []), *parts], 15, 60)
        elif only == "skills" and clean and not updates.get("skills"):
            parts = [p.strip() for p in re.split(r"[,،\n]+|(?:\s+و\s+|\s+and\s+)", clean) if p.strip()]
            updates["skills"] = _unique_list([*(current_profile.get("skills") or []), *parts], 25, 80)
    return updates


async def complete_profile_gaps(
    *,
    message: str,
    profile_draft: dict[str, Any],
    missing_fields: list[str],
    language: str,
    hub_store: Any,
    provider: Optional[dict] = None,
) -> dict[str, Any]:
    lang = _detect_message_language(message, fallback=language)
    ar = lang == "ar"
    draft = dict(profile_draft or {})
    missing = list(missing_fields or [q["field"] for q in compute_missing_fields(draft, lang)])

    parsed_updates: Optional[dict[str, Any]] = None
    primary = provider or (hub_store.get_provider() if hub_store else None)
    candidates = [primary, *(hub_store.get_failover_candidates(primary) if (primary and hub_store) else [])] if primary else []

    prompt = (
        "You are Rafeeq helping a student fill missing profile fields on EVENTIFY.\n"
        f"Currently missing fields: {missing}\n"
        f"Current profile draft: {json.dumps({k: draft.get(k) for k in ('name','headline','major','city','location','about','skills','interests')}, ensure_ascii=False)}\n"
        "Extract ONLY fields clearly provided in the user's message below into JSON (`updates` object).\n"
        "Allowed `major` keys: 'it', 'engineering', 'data_ai', 'business', 'design', 'other'.\n"
        "Allowed `city` keys: 'amman', 'irbid', 'zarqa', 'balqa', 'madaba', 'karak', 'tafilah', 'maan', 'aqaba', 'jerash', 'ajloun', 'mafraq'.\n"
        "Return strict JSON: {\"updates\": {\"headline\"?: str, \"major\"?: str, \"city\"?: str, \"location\"?: str, \"about\"?: str, \"skills\"?: [str], \"interests\"?: [str]}}.\n"
        f"User message: {message}"
    )

    for cand in candidates:
        try:
            llm = build_langchain_chat_model(cand)
            res = await llm.ainvoke([
                SystemMessage(content="Extract profile fields from user's answer into valid JSON only."),
                HumanMessage(content=prompt),
            ])
            txt = getattr(res, "content", "")
            if isinstance(txt, list):
                txt = "".join(p.get("text", "") if isinstance(p, dict) else str(p) for p in txt)
            obj = _clean_json_payload(str(txt))
            if isinstance(obj, dict):
                cand_updates = obj.get("updates") if isinstance(obj.get("updates"), dict) else obj
                if isinstance(cand_updates, dict):
                    parsed_updates = cand_updates
                    break
        except (ProviderCallError, Exception):
            continue

    heuristic_updates = _heuristic_parse_gap_reply(message, missing, draft)
    raw_updates = parsed_updates or heuristic_updates
    for k, v in heuristic_updates.items():
        if not raw_updates.get(k):
            raw_updates[k] = v

    clean_updates: dict[str, Any] = {}
    if raw_updates.get("headline"):
        clean_updates["headline"] = str(raw_updates["headline"]).strip()[:150]
    if raw_updates.get("major"):
        m = _normalize_major(raw_updates["major"])
        if m:
            clean_updates["major"] = m
    if raw_updates.get("city"):
        c = _normalize_city(raw_updates["city"])
        if c:
            clean_updates["city"] = c
            clean_updates["location"] = str(raw_updates.get("location") or f"{CITY_LABELS[c]['en']}, Jordan")[:150]
    elif raw_updates.get("location"):
        clean_updates["location"] = str(raw_updates["location"]).strip()[:150]
    if raw_updates.get("about"):
        clean_updates["about"] = str(raw_updates["about"]).strip()[:600]
    if isinstance(raw_updates.get("skills"), list) and raw_updates["skills"]:
        clean_updates["skills"] = _unique_list([*(draft.get("skills") or []), *raw_updates["skills"]], 25, 80)
    if isinstance(raw_updates.get("interests"), list) and raw_updates["interests"]:
        clean_updates["interests"] = _unique_list([*(draft.get("interests") or []), *raw_updates["interests"]], 15, 60)

    merged = {**draft, **clean_updates}
    next_questions = compute_missing_fields(merged, lang)

    if clean_updates:
        if next_questions:
            next_q = next_questions[0]["prompt"]
            reply = (
                f"تم الحفظ بنجاح! ✅ ({'، '.join(clean_updates.keys())})\n\n💬 {next_q}"
                if ar
                else f"Got it, saved! ✅\n\n💬 {next_q}"
            )
        else:
            reply = (
                "ممتاز! 🎉 اكتملت كل بيانات ملفك الشخصي بنجاح وصار حسابك جاهزاً لترشيح أدق الفرص!"
                if ar
                else "Awesome! 🎉 Your profile is now completely filled and ready for tailored AI recommendations!"
            )
    else:
        ask_now = next_questions[0]["prompt"] if next_questions else ("ما الذي تود إضافته لملفك؟" if ar else "What would you like to add to your profile?")
        reply = (
            f"لم ألتقط المعلومة بوضوح، هل يمكنك توضيحها؟\n💬 {ask_now}"
            if ar
            else f"I didn't quite catch that field — could you clarify?\n💬 {ask_now}"
        )

    return {
        "updated_fields": clean_updates,
        "updated_profile": merged,
        "missing_fields": [q["field"] for q in next_questions],
        "questions": next_questions,
        "rafeeq_reply": reply,
    }
