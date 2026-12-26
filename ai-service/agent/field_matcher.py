import math
import re
from typing import Any, Optional

import numpy as np

from agent.cv_analyzer import MAJOR_LABELS, _TECH_SKILLS, _normalize_major
from agent.rafeeq_agent import _extract_cv_preview, _norm_ar
from providers.hub import embed_texts
from rag.text_utils import expand_query_tokens, tokenize

_FIELD_KEYWORDS: dict[str, tuple[str, ...]] = {
    "data_ai": (
        "artificial intelligence", "machine learning", "deep learning", "data science",
        "data analytics", "data analysis", "nlp", "natural language", "computer vision",
        "llm", "rag", "langchain", "generative ai", "neural network", "kaggle", "pytorch",
        "tensorflow", "scikit-learn", "pandas", "numpy", "power bi", "tableau",
        "ذكاء اصطناعي", "الذكاء الاصطناعي", "علم البيانات", "علوم البيانات", "تعلم الالة",
        "تعلم الآلة", "تحليل البيانات", "تعلّم عميق", "نماذج لغوية",
    ),
    "it": (
        "computer science", "software engineering", "software development", "information technology",
        "programming", "coding", "hackathon", "web development", "fullstack", "full-stack",
        "frontend", "backend", "cybersecurity", "cyber security", "ctf", "capture the flag",
        "cloud computing", "devops", "docker", "kubernetes", "api", "rest api", "graphql", "database", "sql",
        "react", "next.js", "laravel", "php", "javascript", "typescript", "flutter", "node.js", "django",
        "fastapi", "spring boot", "mobile app", "developer", "tech summit", "tech hub", "qa", "software testing",
        "تكنولوجيا المعلومات", "تقنية المعلومات", "علوم الحاسوب", "علم الحاسوب",
        "هندسة برمجيات", "هندسة البرمجيات", "برمجة", "البرمجة", "تطوير ويب", "تطوير مواقع",
        "تطوير تطبيقات", "هاكاثون", "امن سيبراني", "أمن سيبراني", "قواعد بيانات", "حوسبة سحابية", "تقني",
        "مطور", "برمجيات",
    ),
    "engineering": (
        "robotics", "mechatronics", "embedded systems", "iot", "internet of things",
        "arduino", "raspberry pi", "electrical engineering", "mechanical engineering",
        "civil engineering", "computer engineering", "industrial engineering", "biomedical engineering", "hardware",
        "circuit", "cad", "autocad", "solidworks", "matlab", "ros", "renewable energy", "engineering",
        "روبوتات", "ميكاترونكس", "انظمة مدمجة", "أنظمة مدمجة", "انترنت الاشياء",
        "إنترنت الأشياء", "هندسة كهربائية", "هندسة ميكانيكية", "هندسة مدنية", "هندسة طبية",
        "هندسة حاسوب", "هندسة صناعية", "طاقة متجددة", "هندسة",
    ),
    "design": (
        "ui/ux", "ux/ui", "user experience", "user interface", "figma", "graphic design",
        "product design", "branding", "typography", "motion graphics", "3d modeling", "adobe xd",
        "photoshop", "illustrator", "sketch", "wireframe", "prototype",
        "تصميم", "تجربة المستخدم", "واجهة المستخدم", "واجهات المستخدم", "جرافيك",
        "تصميم جرافيك", "هوية بصرية", "موشن جرافيك",
    ),
    "business": (
        "entrepreneurship", "startup", "startups", "business", "marketing", "digital marketing",
        "finance", "accounting", "management", "project management", "product management",
        "pitch", "pitching", "venture", "commerce", "e-commerce", "supply chain", "sales",
        "leadership", "economics", "business plan", "incubation",
        "ريادة اعمال", "ريادة الأعمال", "مشاريع ناشئة", "شركات ناشئة", "تسويق",
        "التسويق الرقمي", "ادارة اعمال", "إدارة أعمال", "إدارة مشاريع", "مالية", "محاسبة", "استثمار",
        "تجارة الكترونية", "تجارة إلكترونية", "خطة عمل", "حاضنة اعمال", "حاضنة أعمال",
    ),
}

_RELATED_FIELD_PAIR: set[tuple[str, str]] = {
    ("it", "data_ai"),
    ("data_ai", "it"),
}

_STOP_WORDS = {
    "the", "and", "for", "with", "from", "this", "that", "your", "into", "about",
    "over", "have", "will", "are", "was", "were", "all", "can", "you", "our",
    "من", "في", "على", "الى", "إلى", "عن", "مع", "هذا", "هذه", "التي", "الذي",
    "كان", "يكون", "بين", "كل", "أو", "او", "تم", "بعد", "قبل", "حول", "ان", "أن",
}


def _compile_word_match(keyword: str, normalized_text: str) -> bool:
    kw = _norm_ar(keyword)
    if not kw:
        return False
    if len(kw) <= 3 and kw.isascii():
        return bool(re.search(rf"(?<![a-z0-9]){re.escape(kw)}(?![a-z0-9])", normalized_text))
    return kw in normalized_text


def infer_text_majors(text: str, limit: int = 2) -> list[str]:
    """Classify any Arabic/English text into canonical ProfileOptions major keys."""
    norm = _norm_ar(text or "")
    if not norm:
        return []

    scores: dict[str, int] = {}
    for major_key, cues in _FIELD_KEYWORDS.items():
        hits = 0
        for cue in cues:
            if _compile_word_match(cue, norm):
                hits += 2 if len(cue.split()) > 1 else 1
        if hits > 0:
            scores[major_key] = hits

    if not scores:
        fallback = _normalize_major(text)
        return [fallback] if fallback and fallback != "other" else []

    ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    top_score = ranked[0][1]
    result = [ranked[0][0]]
    for key, val in ranked[1:]:
        if len(result) >= limit:
            break
        if val >= max(2, math.ceil(top_score * 0.55)):
            result.append(key)
    return result


def _extract_known_skills(text: str) -> list[str]:
    low = (text or "").lower()
    if not low:
        return []
    found: list[str] = []
    for skill in _TECH_SKILLS:
        pat = rf"(?<![a-z0-9]){re.escape(skill.lower())}(?![a-z0-9])"
        if re.search(pat, low):
            found.append(skill)
    return found


def build_student_field_profile(student_context: Optional[dict]) -> dict[str, Any]:
    """Build a unified student field & skills profile combining DB fields and uploaded CV text."""
    ctx = student_context or {}
    raw_major = str(ctx.get("major") or "").strip().lower()
    canonical_major = raw_major if raw_major in MAJOR_LABELS and raw_major != "other" else _normalize_major(raw_major)
    if canonical_major == "other":
        canonical_major = None

    cv_text = _extract_cv_preview(ctx)[:5000]
    exp_lines = []
    for item in (ctx.get("experience") or []):
        if isinstance(item, dict):
            exp_lines.append(" ".join(str(item.get(k) or "") for k in ("title", "organization", "description")))
        elif isinstance(item, str):
            exp_lines.append(item)

    course_lines = [
        f"{c.get('title', '')} {c.get('provider', '')}"
        for c in (ctx.get("courses") or [])
        if isinstance(c, dict)
    ]
    sub_lines = [
        f"{s.get('title', '')} {s.get('description', '')}"
        for s in (ctx.get("submissions") or [])
        if isinstance(s, dict)
    ]

    profile_text_parts = [
        str(ctx.get("headline") or ""),
        str(ctx.get("about") or ""),
        " ".join(str(s) for s in (ctx.get("skills") or [])),
        " ".join(str(i) for i in (ctx.get("interests") or [])),
        " ".join(exp_lines),
        " ".join(course_lines),
        " ".join(sub_lines),
        cv_text,
    ]
    combined_text = "\n".join(p for p in profile_text_parts if p and p.strip())

    # Combine explicit DB skills + technical skills found in CV/headline/about
    explicit_skills = [str(s).strip() for s in (ctx.get("skills") or []) if str(s).strip()]
    cv_skills = _extract_known_skills(f"{ctx.get('headline') or ''}\n{ctx.get('about') or ''}\n{cv_text}")
    seen_skills: set[str] = set()
    all_skills: list[str] = []
    for s in [*explicit_skills, *cv_skills]:
        k = s.lower()
        if k not in seen_skills:
            seen_skills.add(k)
            all_skills.append(s)

    inferred = infer_text_majors(f"{ctx.get('headline') or ''} {' '.join(all_skills[:12])}\n{cv_text}", limit=3)

    student_majors: list[str] = []
    if canonical_major:
        student_majors.append(canonical_major)
    for m in inferred:
        if m not in student_majors and len(student_majors) < 3:
            student_majors.append(m)

    # Rich token set for lexical similarity when skills aren't explicitly listed
    tokens = {t for t in expand_query_tokens(tokenize(combined_text[:3500])) if len(t) > 2 and t not in _STOP_WORDS}

    embed_text = "\n".join(
        p for p in [
            f"Major: {MAJOR_LABELS.get(canonical_major or '', {}).get('en', raw_major)}",
            f"Headline: {ctx.get('headline') or ''}",
            f"Skills: {', '.join(all_skills[:20])}",
            f"Interests: {', '.join(str(x) for x in (ctx.get('interests') or [])[:10])}",
            f"About & Experience: {(ctx.get('about') or '')[:500]} {' '.join(exp_lines)[:500]}",
            f"CV Highlights: {cv_text[:1800]}",
        ] if p.split(":", 1)[-1].strip()
    )

    return {
        "primary_major": canonical_major or (student_majors[0] if student_majors else None),
        "majors": student_majors,
        "skills": all_skills,
        "cv_detected": bool(cv_text.strip()),
        "cv_skills": cv_skills[:15],
        "tokens": tokens,
        "embed_text": embed_text.strip(),
        "has_signal": bool(student_majors or all_skills or tokens),
    }


def _cosine_sim(a: Optional[list[float]], b: Optional[list[float]]) -> Optional[float]:
    if not a or not b or len(a) != len(b):
        return None
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom <= 1e-8:
        return None
    return float(np.dot(va, vb) / denom)


def _format_major_labels(majors: list[str], lang: str) -> str:
    if not majors:
        return "عام" if lang == "ar" else "General"
    key = "ar" if lang == "ar" else "en"
    labels = [MAJOR_LABELS[m][key] for m in majors if m in MAJOR_LABELS]
    return (" / ".join(labels[:2])) if labels else ("عام" if lang == "ar" else "General")


def _score_item(
    item_text: str,
    title: str,
    student: dict[str, Any],
    item_vec: Optional[list[float]],
    student_vec: Optional[list[float]],
    lang: str,
) -> dict[str, Any]:
    item_majors = infer_text_majors(item_text, limit=2)
    student_majors = student["majors"]
    primary_student_major = student["primary_major"]

    # 1. Domain / Field alignment
    same_field = False
    domain_score = 0.42  # neutral when student profile or item has no clear domain cue

    if student_majors and item_majors:
        if primary_student_major and primary_student_major in item_majors:
            same_field = True
            domain_score = 1.0
        elif any(m in item_majors for m in student_majors):
            same_field = True
            domain_score = 0.90
        elif primary_student_major and any((primary_student_major, im) in _RELATED_FIELD_PAIR for im in item_majors):
            same_field = True
            domain_score = 0.78
        else:
            same_field = False
            domain_score = 0.10
    elif student_majors and not item_majors:
        # Generic event/post without domain cues: not strictly same-field
        domain_score = 0.38

    # 2. Skill & CV skill overlap
    norm_item = _norm_ar(item_text)
    matched_skills: list[str] = []
    for skill in student["skills"]:
        if _compile_word_match(skill, norm_item):
            matched_skills.append(skill)

    # Also check lexical overlap over tokens from CV/about/experience
    item_tokens = {t for t in expand_query_tokens(tokenize(item_text)) if len(t) > 2 and t not in _STOP_WORDS}
    token_overlap = len(student["tokens"] & item_tokens) if (student["tokens"] and item_tokens) else 0
    lexical_norm = min(1.0, token_overlap / 8.0)

    if matched_skills:
        skill_norm = min(1.0, 0.45 + 0.25 * len(matched_skills))
    else:
        skill_norm = lexical_norm * 0.65

    # Strong skill hits can promote borderline same-field tech overlap
    if not same_field and len(matched_skills) >= 2 and (not item_majors or domain_score >= 0.35):
        same_field = True
        domain_score = max(domain_score, 0.72)

    # 3. Semantic cosine similarity (when embedding provider succeeded)
    cos = _cosine_sim(student_vec, item_vec)
    if cos is not None:
        sem_norm = max(0.0, min(1.0, (cos - 0.42) / 0.40))
        combined = (0.46 * domain_score) + (0.30 * max(skill_norm, lexical_norm)) + (0.24 * sem_norm)
    else:
        combined = (0.58 * domain_score) + (0.42 * max(skill_norm, lexical_norm))

    if not student["has_signal"]:
        score = 50
    else:
        score = int(round(max(12.0, min(98.0, 14.0 + combined * 84.0))))

    # Build human-readable reason in requested language
    student_field_str = _format_major_labels(student_majors, lang)
    item_field_str = _format_major_labels(item_majors, lang)
    top_skills_str = ("، " if lang == "ar" else ", ").join(matched_skills[:3])

    if not student["has_signal"]:
        reason = (
            "أكمل تخصصك أو ارفع سيرتك الذاتية لتفعيل التطابق الذكي حسب مجالك."
            if lang == "ar"
            else "Add your major or upload your CV to unlock personalized field matching."
        )
    elif same_field and matched_skills:
        reason = (
            f"من نفس مجالك ({item_field_str}) ويطابق مهاراتك: {top_skills_str}"
            if lang == "ar"
            else f"Matches your field ({item_field_str}) and skills: {top_skills_str}"
        )
    elif same_field:
        cv_note = "وسيرتك الذاتية" if student["cv_detected"] else "وملفك الشخصي"
        reason = (
            f"يطابق تخصصك ({item_field_str}) بناءً على تخصصك {cv_note}"
            if lang == "ar"
            else f"Aligned with your field ({item_field_str}) from your profile & CV"
        )
    elif matched_skills:
        reason = (
            f"يشترك مع مهاراتك ({top_skills_str}) رغم اختلاف التخصص الرئيسي ({item_field_str})"
            if lang == "ar"
            else f"Shares your skills ({top_skills_str}), though primary field is {item_field_str}"
        )
    else:
        reason = (
            f"مجال مختلف عن تخصصك ({student_field_str}) — تصنيف المحتوى: {item_field_str}"
            if lang == "ar"
            else f"Outside your primary field ({student_field_str}) — classified as {item_field_str}"
        )

    return {
        "match_score": score,
        "same_field": bool(same_field),
        "matched_skills": matched_skills[:5],
        "inferred_majors": item_majors,
        "inferred_field_label": item_field_str,
        "match_reason": reason,
    }


async def match_student_feed(
    *,
    student_context: Optional[dict],
    platform_events: list[dict],
    posts: list[dict],
    language: str = "ar",
    embedding_provider: Optional[dict] = None,
) -> dict[str, Any]:
    """
    Analyze student profile + CV text, then score and rank Events and Posts
    by field alignment, CV/profile skills, and semantic similarity.
    """
    lang = "en" if str(language or "").lower().startswith("en") else "ar"
    student = build_student_field_profile(student_context)

    event_texts: list[str] = []
    for ev in platform_events:
        event_texts.append(
            " | ".join(
                str(x or "")
                for x in (
                    ev.get("title"),
                    ev.get("type"),
                    ev.get("organization"),
                    ev.get("description"),
                    ev.get("requirements"),
                )
                if x
            )
        )

    post_texts: list[str] = []
    for post in posts:
        post_texts.append(
            " | ".join(
                str(x or "")
                for x in (
                    post.get("title"),
                    post.get("type"),
                    post.get("organization"),
                    post.get("event_title"),
                    post.get("body"),
                    post.get("details"),
                )
                if x
            )
        )

    student_vec: Optional[list[float]] = None
    event_vecs: list[Optional[list[float]]] = [None] * len(platform_events)
    post_vecs: list[Optional[list[float]]] = [None] * len(posts)

    if embedding_provider and student["embed_text"] and (event_texts or post_texts):
        all_texts = [student["embed_text"], *event_texts, *post_texts]
        all_vecs = await embed_texts(embedding_provider, all_texts, task_type="SEMANTIC_SIMILARITY")
        if all_vecs and len(all_vecs) == len(all_texts):
            student_vec = all_vecs[0]
            e_len = len(event_texts)
            event_vecs = all_vecs[1 : 1 + e_len]
            post_vecs = all_vecs[1 + e_len :]

    scored_events: list[dict[str, Any]] = []
    for idx, ev in enumerate(platform_events):
        meta = _score_item(
            item_text=event_texts[idx],
            title=str(ev.get("title") or ""),
            student=student,
            item_vec=event_vecs[idx],
            student_vec=student_vec,
            lang=lang,
        )
        scored_events.append({
            "id": ev.get("id"),
            "slug": ev.get("slug"),
            **meta,
        })

    scored_posts: list[dict[str, Any]] = []
    for idx, post in enumerate(posts):
        meta = _score_item(
            item_text=post_texts[idx],
            title=str(post.get("title") or ""),
            student=student,
            item_vec=post_vecs[idx],
            student_vec=student_vec,
            lang=lang,
        )
        scored_posts.append({
            "id": post.get("id"),
            **meta,
        })

    scored_events.sort(key=lambda x: (1 if x["same_field"] else 0, x["match_score"]), reverse=True)
    scored_posts.sort(key=lambda x: (1 if x["same_field"] else 0, x["match_score"]), reverse=True)

    return {
        "ok": True,
        "profile_analysis": {
            "primary_major": student["primary_major"],
            "majors": student["majors"],
            "field_label": _format_major_labels(student["majors"], lang),
            "skills_count": len(student["skills"]),
            "top_skills": student["skills"][:12],
            "cv_analyzed": student["cv_detected"],
            "has_signal": student["has_signal"],
        },
        "events": scored_events,
        "posts": scored_posts,
        "semantic_enabled": bool(student_vec),
    }
