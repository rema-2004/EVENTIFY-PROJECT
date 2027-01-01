"""Single-event scoped assistant helpers for the Event Rafeeq popup (text & voice)."""
import re
from typing import Any, Optional

from agent.guardrails import (
    _AUTO_EVENT_SUMMARY_MARKER,
    _SHORT_ACK_OR_GREETING_RE,
    _is_off_topic_query,
    _norm_ar,
)
from rag.text_utils import tokenize


def _resolve_scoped_event(event_scope: Optional[dict], platform_events: list[dict]) -> Optional[dict]:
    if not isinstance(event_scope, dict):
        return None
    slug = str(event_scope.get("slug") or "").strip()
    title = str(event_scope.get("title") or "").strip()
    if not slug and not title:
        return None

    matched = None
    for ev in platform_events or []:
        ev_slug = str(ev.get("slug") or "").strip()
        ev_title = str(ev.get("title") or "").strip()
        if slug and ev_slug and ev_slug.lower() == slug.lower():
            matched = ev
            break
        if title and ev_title and _norm_ar(ev_title) == _norm_ar(title):
            matched = ev
            break

    merged: dict[str, Any] = {}
    for k, v in event_scope.items():
        if v not in (None, "", []):
            merged[k] = v
    if matched:
        for k, v in matched.items():
            if v not in (None, "", []):
                merged[k] = v
    if "mode" in event_scope:
        merged["mode"] = event_scope.get("mode") or "text"
    return merged


def _build_scoped_event_summary_reply(
    language: str,
    ev: dict,
    student_context: Optional[dict] = None,
    voice_mode: bool = False,
    cv_preview: str = "",
    scoped_teams: Optional[list[dict]] = None,
) -> str:
    ar = language == "ar"
    title = str(ev.get("title") or ("هذه الفعالية" if ar else "this event")).strip()
    ev_type = str(ev.get("type") or "event").lower()
    org = str(ev.get("organization") or "EVENTIFY").strip()
    loc = str(ev.get("location") or ("أونلاين" if ar else "Online")).strip()
    deadline = str(ev.get("registration_deadline") or "").strip()
    start_date = str(ev.get("start_date") or "").strip()
    reg_status = str(ev.get("registration_status") or "").strip()
    reg_opens = str(ev.get("registration_start_date") or "").strip()
    reqs = str(ev.get("requirements") or "").strip()
    desc = str(ev.get("description") or "").strip()
    prize = str(ev.get("prize") or "").strip()
    ptype = str(ev.get("participation_type") or "").strip()
    team_size = str(ev.get("team_size") or "").strip()
    skills = [str(s).strip() for s in ((student_context or {}).get("skills") or []) if str(s).strip()]

    type_word_ar = {"competition": "مسابقة", "workshop": "ورشة عمل", "course": "دورة تدريبية", "event": "فعالية"}.get(ev_type, "فعالية")
    type_word_en = {"competition": "competition", "workshop": "workshop", "course": "course", "event": "event"}.get(ev_type, "event")

    hay = f"{title} {desc} {reqs}".lower()
    matched_skills = [s for s in skills if s.lower() in hay]
    if not matched_skills and cv_preview:
        cv_low = cv_preview.lower()
        for tok in ("python", "react", "javascript", "typescript", "sql", "ai", "ml", "data", "figma", "ui/ux", "cloud", "docker", "fastapi", "laravel", "cyber", "flutter"):
            if tok in cv_low and tok in hay and tok.upper() not in [m.upper() for m in matched_skills]:
                matched_skills.append(tok.upper() if len(tok) <= 3 else tok.title())

    is_team_event = ptype == "team" or ev_type == "competition"
    open_teams = [t for t in (scoped_teams or []) if t.get("is_recruiting", True)][:2]

    if ar:
        parts = [f"خليني ألخصلك «{title}» ببساطة وبأسلوب سريع: هي {type_word_ar} بتقدّمها {org}، ومكانها {loc}."]
        if desc:
            short_desc = desc[:220].rsplit(" ", 1)[0] + ("..." if len(desc) > 220 else "")
            parts.append(f"فكرتها ببساطة: {short_desc}")
        timing = []
        if start_date:
            timing.append(f"بتبدأ بتاريخ {start_date}")
        if reg_status == "not_started" and reg_opens:
            timing.append(f"التسجيل يفتح بتاريخ {reg_opens}")
        elif reg_status == "closed":
            timing.append("التسجيل فيها مغلق حالياً")
        if deadline:
            timing.append(f"وآخر موعد للتسجيل هو {deadline}")
        if is_team_event:
            timing.append("والمشاركة فيها كفريق" + (f" ({team_size})" if team_size else ""))
        elif ptype == "solo":
            timing.append("والتسجيل فيها فردي")
        if timing:
            parts.append("، ".join(timing) + ".")
        if reqs:
            short_reqs = reqs[:160].rsplit(" ", 1)[0] + ("..." if len(reqs) > 160 else "")
            parts.append(f"بالنسبة للشروط المطلوبة: {short_reqs}")
        if prize:
            parts.append(f"وكمان فيها ميزة/جائزة حلوة: {prize}.")
        if matched_skills:
            parts.append(f"من مهاراتك وسيرتك الذاتية: خبرتك في {' و'.join(matched_skills)} بتناسبها كثير!")
        if is_team_event and open_teams:
            t_names = "، ".join(f"{t.get('name')} ({t.get('vacancy_role') or 'عضو'})" for t in open_teams)
            parts.append(f"وإذا بدك فريق، في فرق مفتوحة لهالفعالية مثل: {t_names}.")
        parts.append("اسألني إذا بدك نقيّم مناسبتها لملفك، نقترح أفكار، أو أسجّلك فيها!" if voice_mode else "💬 اسألني أي شيء عن هذه الفعالية: تقييم تناسبها مع الـ CV، أفكار مشاريع، فرق مفتوحة، أو أساعدك بالتسجيل فيها!")
        return " ".join(parts) if voice_mode else "\n\n".join(parts)

    parts = [f"Here's a quick, friendly rundown of \"{title}\": it's a {type_word_en} hosted by {org} ({loc})."]
    if desc:
        short_desc = desc[:220].rsplit(" ", 1)[0] + ("..." if len(desc) > 220 else "")
        parts.append(f"In short: {short_desc}")
    details = []
    if start_date:
        details.append(f"starts on {start_date}")
    if reg_status == "not_started" and reg_opens:
        details.append(f"registration opens on {reg_opens}")
    elif reg_status == "closed":
        details.append("registration is currently closed")
    if deadline:
        details.append(f"registration closes on {deadline}")
    if is_team_event:
        details.append("team participation" + (f" ({team_size})" if team_size else ""))
    elif ptype == "solo":
        details.append("solo registration")
    if details:
        parts.append("Quick logistics: " + ", ".join(details) + ".")
    if reqs:
        short_reqs = reqs[:160].rsplit(" ", 1)[0] + ("..." if len(reqs) > 160 else "")
        parts.append(f"What you'll need: {short_reqs}")
    if prize:
        parts.append(f"Perks/Prize: {prize}.")
    if matched_skills:
        parts.append(f"From your skills & CV: {', '.join(matched_skills)} aligns nicely with this opportunity!")
    if is_team_event and open_teams:
        t_names = ", ".join(f"{t.get('name')} ({t.get('vacancy_role') or 'Member'})" for t in open_teams)
        parts.append(f"Open teams for this event include: {t_names}.")
    parts.append("Ask me about CV fit, project ideas, open teams, or registering for this event!")
    return " ".join(parts) if voice_mode else "\n\n".join(parts)


def _build_scoped_refusal_reply(language: str, ev: dict, voice_mode: bool = False) -> str:
    ar = language == "ar"
    title = str(ev.get("title") or ("هذه الفعالية" if ar else "this event")).strip()
    if ar:
        if voice_mode:
            return f"يا صديقي، في هذه النافذة أنا مخصص فقط للإجابة عن كل ما يتعلق بفعالية {title}. إذا حاب تسأل عن أي موضوع ثاني أو فرص أخرى، افتح محادثة رفيق الرئيسية."
        return f"😊 في هذه النافذة أنا مخصّص **فقط** لمساعدتك والإجابة عن أسئلتك حول **«{title}»**.\n\nلو حاب تسأل عن مواضيع عامة أو فعاليات ثانية، تقدر تفتح محادثة رفيق الرئيسية من القائمة. شو حاب تعرف كمان عن هذه الفعالية؟"
    if voice_mode:
        return f"Hey friend, in this mini window I can only answer questions about {title}. For anything else, feel free to open the main Rafeeq chat!"
    return f"😊 In this mini assistant window, I can **only** answer questions about **\"{title}\"**.\n\nFor other events or general questions, please open the main Rafeeq chat. What else would you like to know about this opportunity?"


def _is_on_topic_for_scoped_fallback(qn: str, ev: dict) -> bool:
    if not qn or _AUTO_EVENT_SUMMARY_MARKER.lower() in qn:
        return True
    if _is_off_topic_query(qn):
        return False
    if _SHORT_ACK_OR_GREETING_RE.match(qn):
        return True
    other_ev_cue = re.search(r"(?:فعاليات\s*ثاني|فرص\s*ثاني|مسابقات\s*غيرها|غير\s*ه[ذد]ه|other\s+event|other\s+opportunit|another\s+event)", qn)
    if other_ev_cue:
        return False
    event_cues = re.compile(
        r"(?:ملخص|لخص|خلاصه|فكره|فكر|افكار|مقترح|مشروع|مشاريع|تطبيق|استعد|تحضير|خطه|تفاصيل|موعد|متى|تاريخ|تنتهي|تبدأ|مكان|موقع|اونلاين|حضور|شروط|متطلب|تحتاج|تطلب|مناسب|تناسب|يناسب|مهارات|سي\s*في|سيره|تخصص|خبرات|جائزه|جوائز|شهاده|شهادات|مزايا|سجل|تسجيل|انضم|فريق|فرق|افرقه|تيم|تشكيل|اعضاء|شواغر|منظم|جهه|حفظ|احفظ|هذي|هذه|هادي|هاي|عنها|فيها|بها|الفعالي[هة]|المسابق[هة]|الدور[هة]|الورش[هة]|summar|detail|when|date|deadline|where|location|online|require|skill|cv|resume|fit|match|idea|brainstorm|suggest|project|prep|prepare|prize|certif|register|apply|team|teammate|join|who|host|save|this\s+event|about\s+it)",
        re.I,
    )
    if event_cues.search(qn):
        return True
    ev_tokens = set(tokenize(f"{ev.get('title', '')} {ev.get('description', '')} {ev.get('requirements', '')}"))
    q_tokens = set(tokenize(qn))
    return len(ev_tokens & q_tokens) >= 1
