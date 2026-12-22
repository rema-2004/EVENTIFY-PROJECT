import base64
import re
from typing import Any, Optional
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool

from agent.tech_knowledge import match_entity_lookup_reply, match_tech_concept_reply
from providers.hub import ProviderCallError, build_langchain_chat_model
from rag.loader import extract_text_from_bytes
from rag.store import SimpleRagStore
from rag.text_utils import select_language_text

_MEMORY_PATTERNS = [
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


def _is_howto_question(qn: str) -> bool:
    """Detect procedural EVENTIFY platform questions across Arabic dialects and English."""
    if _EXPLICIT_HOWTO_RE.search(qn):
        return True
    if _PROCEDURAL_CUE_RE.search(qn) and _PLATFORM_ACTION_RE.search(qn):
        return True
    return False

_TYPE_LABELS_AR = {
    "competition": "🏆 مسابقة / هاكاثون",
    "workshop": "🛠️ ورشة عمل",
    "course": "📚 دورة تدريبية",
    "event": "🎯 فعالية",
}

_TYPE_LABELS_EN = {
    "competition": "🏆 Competition / Hackathon",
    "workshop": "🛠️ Workshop",
    "course": "📚 Course",
    "event": "🎯 Event",
}


def _event_link(ev: dict) -> str:
    slug = str(ev.get("slug") or "").strip()
    return f"/app/opportunity?event={slug}" if slug else "/app/explore"


def _extract_cv_preview(student_context: Optional[dict]) -> str:
    if not student_context:
        return ""
    b64 = student_context.get("cv_file_b64")
    if not b64:
        return ""
    try:
        raw = base64.b64decode(b64)
        filename = student_context.get("cv_name") or "cv.pdf"
        text = extract_text_from_bytes(filename, raw)
        return re.sub(r"\s+", " ", text).strip()[:900]
    except Exception:
        return ""


def _format_personalized_match_reply(
    language: str,
    student_context: Optional[dict],
    platform_events: list[dict],
    cv_preview: str,
) -> str:
    ar = language == "ar"
    ctx = student_context or {}
    name = ctx.get("name") or ("صديقي" if ar else "there")
    skills = [str(s).strip() for s in (ctx.get("skills") or []) if str(s).strip()]
    major = ctx.get("major")
    headline = ctx.get("headline")
    has_cv = bool(ctx.get("has_cv"))
    cv_name = ctx.get("cv_name")
    regs = ctx.get("registrations") or []

    blocks: list[str] = []

    if ar:
        intro = f"أهلاً **{name}**! ✨ اطّلعتُ على ملفك وبياناتك في **EVENTIFY**:"
        profile_lines = []
        if headline or major:
            profile_lines.append(f"🎓 التخصص / التعريف: **{headline or major}**")
        if skills:
            profile_lines.append(f"🛠️ مهاراتك الحالية: **{'، '.join(skills)}**")
        else:
            profile_lines.append("🛠️ لم تُضف مهارات في ملفك بعد.")
        if has_cv:
            cv_note = f"📄 السيرة الذاتية: **{cv_name or 'ملف CV محفوظ'}**"
            if cv_preview:
                cv_note += f"\n📝 مقتطف من الـ CV: {cv_preview[:180]}..."
            profile_lines.append(cv_note)
        else:
            profile_lines.append("📄 لم ترفع ملف CV بصيغة PDF بعد — يمكنك رفعه من [صفحة السيرة الذاتية](/app/upload-cv) لتحسين دقة التطابق.")
        if regs:
            profile_lines.append(f"📋 لديك حالياً **{len(regs)}** تسجيل/طلب على المنصة.")
        blocks.append(intro + "\n" + "\n".join(profile_lines))
    else:
        intro = f"Hey **{name}**! ✨ Here is what I found in your **EVENTIFY** profile:"
        profile_lines = []
        if headline or major:
            profile_lines.append(f"🎓 Track / Headline: **{headline or major}**")
        if skills:
            profile_lines.append(f"🛠️ Listed skills: **{', '.join(skills)}**")
        if has_cv:
            profile_lines.append(f"📄 Uploaded CV: **{cv_name or 'Saved CV'}**")
        else:
            profile_lines.append("📄 No PDF CV uploaded yet — upload yours at [Upload CV](/app/upload-cv) for stronger matching.")
        blocks.append(intro + "\n" + "\n".join(profile_lines))

    if platform_events:
        hay_extra = cv_preview.lower()
        skill_tokens = [s.lower() for s in skills] + ([str(major).lower()] if major else [])
        scored: list[tuple[int, list[str], dict]] = []
        for ev in platform_events:
            hay = f"{ev.get('title', '')} {ev.get('description', '')} {ev.get('requirements', '')} {ev.get('type', '')}".lower()
            matched = [s for s in skills if s.lower() in hay]
            bonus = 1 if (major and str(major).lower() in hay) else 0
            if "ai" in hay and (
                any(t in ("python", "it", "ai", "ml", "machine learning", "data_ai") for t in skill_tokens)
                or "ai" in hay_extra
                or "python" in hay_extra
            ):
                bonus += 1
            scored.append((len(matched) * 3 + bonus, matched, ev))
        scored.sort(key=lambda x: x[0], reverse=True)

        header = "🚀 **أنسب الفرص لك حالياً داخل منصة EVENTIFY:**" if ar else "🚀 **Best-matching opportunities for you on EVENTIFY:**"
        blocks.append(header)
        for _, matched, ev in scored[:4]:
            ev_type = ev.get("type", "event")
            type_label = (_TYPE_LABELS_AR if ar else _TYPE_LABELS_EN).get(ev_type, ev_type.title())
            link = _event_link(ev)
            title = ev.get("title") or ("فرصة" if ar else "Opportunity")
            loc = ev.get("location") or ("أونلاين" if ar else "Online")
            reason = (
                f"🎯 تطابق مباشر مع مهاراتك: **{'، '.join(matched)}**"
                if matched
                else ("💡 مناسبة لتطوير مسارك العملي على المنصة" if ar else "💡 Great fit to grow your profile on EVENTIFY")
            )
            blocks.append(f"{type_label}: **[{title}]({link})**\n📍 {loc}  |  {reason}")

    closing = (
        "💬 تحب نبدأ التحضير لوحدة من هذه الفرص أو تبحث عن فريق في [صفحة الفرق](/app/teams)؟"
        if ar
        else "💬 Want help preparing for one of these, or finding teammates on [Teams](/app/teams)?"
    )
    blocks.append(closing)
    return "\n\n".join(blocks)


def _format_live_opportunities_reply(language: str, query: str, platform_events: list[dict]) -> str:
    ar = language == "ar"
    if platform_events:
        q_low = query.lower()
        kw_map = {
            "هاكاثون": "competition",
            "مسابق": "competition",
            "hackathon": "competition",
            "ورشة": "workshop",
            "ورش": "workshop",
            "workshop": "workshop",
            "دورة": "course",
            "دورات": "course",
            "course": "course",
        }
        wanted_type = next((v for k, v in kw_map.items() if k in q_low), None)
        filtered = [e for e in platform_events if (not wanted_type or e.get("type") == wanted_type)]
        items = filtered or platform_events

        intro = (
            "أهلاً بك! ✨ يسعدني مساعدتك — هذه أحدث الفرص المتاحة حالياً داخل منصة **EVENTIFY** فقط:"
            if ar
            else "Hey there! ✨ Glad to help — here are the active opportunities currently open on **EVENTIFY**:"
        )
        blocks: list[str] = [intro]
        for ev in items[:8]:
            ev_type = ev.get("type", "event")
            type_label = (_TYPE_LABELS_AR if ar else _TYPE_LABELS_EN).get(ev_type, ev_type.title())
            loc = ev.get("location") or ("أونلاين" if ar else "Online")
            deadline = ev.get("registration_deadline")
            org_name = ev.get("organization")
            link = _event_link(ev)
            title = ev.get("title") or ("فرصة" if ar else "Opportunity")
            meta_parts = [f"📍 {loc}"]
            if org_name:
                meta_parts.append(f"🏢 {org_name}")
            if deadline:
                meta_parts.append(f"⏳ {'آخر موعد:' if ar else 'Deadline:'} {deadline}")
            blocks.append(f"{type_label}: **[{title}]({link})**\n{'  |  '.join(meta_parts)}")

        closing = (
            "💬 أي فعالية لفتت انتباهك؟ أخبرني باسمها أو بتخصصك لأرشّح لك الأنسب وأساعدك بالتسجيل أو تكوين فريق!"
            if ar
            else "💬 Which one catches your eye? Tell me your major or skills and I'll help you pick the best fit or find a team!"
        )
        blocks.append(closing)
        return "\n\n".join(blocks)

    return (
        "أهلاً بك! 🔎 لا توجد فعاليات منشورة مطابقة حالياً في منصة **EVENTIFY**.\n\nيمكنك تصفح [استكشاف الفرص](/app/explore) أولاً بأول ✨"
        if ar
        else "🔎 No published opportunities match right now on **EVENTIFY**.\n\nCheck [Explore Opportunities](/app/explore) anytime ✨"
    )


def _format_teams_reply(language: str, teams: list[dict]) -> str:
    ar = language == "ar"
    if not teams:
        return (
            "👥 لا توجد فرق مفتوحة حالياً في قاعدة البيانات.\n\nيمكنك إنشاء فريقك الخاص من [إنشاء فريق](/app/create-team) أو متابعة [صفحة الفرق](/app/teams) ✨"
            if ar
            else "👥 No open teams found right now.\n\nYou can start one at [Create Team](/app/create-team) or browse [Teams](/app/teams) ✨"
        )

    blocks = ["👥 **الفرق النشطة والمفتوحة حالياً في EVENTIFY:**" if ar else "👥 **Open & Recruiting Teams on EVENTIFY:**"]
    for t in teams[:6]:
        role = t.get("vacancy_role") or ("عضو فريق" if ar else "Team Member")
        skills = ", ".join(t.get("vacancy_skills") or t.get("skills") or [])
        ev_title = t.get("event_title")
        ev_slug = t.get("event_slug")
        ev_part = f"**[{ev_title}](/app/opportunity?event={ev_slug})**" if (ev_title and ev_slug) else (ev_title or "")
        line = f"🚀 **{t.get('name')}** ({t.get('members_count', 0)}/{t.get('max_members', 4)})"
        if t.get("is_recruiting"):
            line += f" — {'مطلوب:' if ar else 'Looking for:'} **{role}**"
        if skills:
            line += f"\n🛠️ {skills}"
        if ev_part:
            line += f"\n🏆 {ev_part}"
        blocks.append(line)
    blocks.append("💬 تقدر تتصفح كل الفرق وتطلب الانضمام عبر [صفحة الفرق](/app/teams)." if ar else "💬 Browse and request to join any team on [Teams](/app/teams).")
    return "\n\n".join(blocks)


def _format_organizations_reply(language: str, orgs: list[dict]) -> str:
    ar = language == "ar"
    if not orgs:
        return "🏢 لا توجد منظمات معتمدة مسجلة حالياً." if ar else "🏢 No approved organizations listed right now."
    blocks = ["🏢 **المنظمات والجهات المعتمدة في منصة EVENTIFY:**" if ar else "🏢 **Verified Organizations on EVENTIFY:**"]
    for o in orgs[:8]:
        slug = o.get("slug")
        name = o.get("name")
        title_md = f"**[{name}](/app/organization/{slug})**" if slug else f"**{name}**"
        loc = ", ".join(x for x in (o.get("city"), o.get("country")) if x)
        meta = "  |  ".join(x for x in (o.get("type"), loc) if x)
        blocks.append(f"✨ {title_md}" + (f"\n📍 {meta}" if meta else ""))
    return "\n\n".join(blocks)


def _format_posts_reply(language: str, posts: list[dict]) -> str:
    ar = language == "ar"
    if not posts:
        return (
            "📰 لا توجد منشورات جديدة حالياً — تابع [صفحة المنشورات](/app/posts) للمستجدات."
            if ar
            else "📰 No recent posts yet — check [Posts](/app/posts) for updates."
        )
    blocks = ["📰 **أحدث المنشورات والإعلانات على EVENTIFY:**" if ar else "📰 **Latest Announcements & Posts on EVENTIFY:**"]
    for p in posts[:6]:
        org = p.get("organization") or "EVENTIFY"
        ev = f" — [{p.get('event_title')}](/app/opportunity?event={p.get('event_slug')})" if (p.get("event_title") and p.get("event_slug")) else ""
        blocks.append(f"📢 **{p.get('title')}** ({org}){ev}\n{p.get('body', '')}")
    blocks.append("💬 تصفح كل التحديثات من [صفحة المنشورات](/app/posts)." if ar else "💬 Read all updates on [Posts](/app/posts).")
    return "\n\n".join(blocks)


def _format_student_activity_reply(language: str, ctx: Optional[dict]) -> str:
    ar = language == "ar"
    c = ctx or {}
    regs = c.get("registrations") or []
    saved = c.get("saved_opportunities") or []
    courses = c.get("courses") or []
    teams = c.get("teams") or []
    notifs = c.get("notifications") or []

    blocks = [f"📊 **ملخص نشاطك في EVENTIFY يا {c.get('name') or ('صديقي' if ar else 'friend')}:**"]
    if regs:
        reg_lines = [f"• [{r['event_title']}](/app/opportunity?event={r['event_slug']}) ({r['status']})" for r in regs[:5]]
        blocks.append(("📋 **طلباتك وتسجيلاتك:**\n" if ar else "📋 **Your Registrations:**\n") + "\n".join(reg_lines))
    else:
        blocks.append("📋 لا توجد تسجيلات في فعاليات بعد — استعرض [الفرص](/app/explore)." if ar else "📋 No event registrations yet — check [Explore](/app/explore).")

    if saved:
        sv_lines = [f"• [{s['title']}](/app/opportunity?event={s['slug']})" for s in saved[:5]]
        blocks.append(("🔖 **الفرص المحفوظة:**\n" if ar else "🔖 **Saved Opportunities:**\n") + "\n".join(sv_lines))

    if teams:
        tm_lines = [f"• **{t['team_name']}** ({t['role']} — {t['status']})" for t in teams[:4]]
        blocks.append(("👥 **فرقك:**\n" if ar else "👥 **Your Teams:**\n") + "\n".join(tm_lines))

    if courses:
        cs_lines = [f"• {cs['title']} ({cs.get('provider') or ''})" for cs in courses[:4]]
        blocks.append(("🎓 **دوراتك:**\n" if ar else "🎓 **Your Courses:**\n") + "\n".join(cs_lines))

    unread = sum(1 for n in notifs if not n.get("read"))
    if notifs:
        blocks.append(
            f"🔔 لديك **{unread}** إشعارات غير مقروءة من أصل أحدث {len(notifs)} — راجع [الإشعارات](/app/notifications)."
            if ar
            else f"🔔 You have **{unread}** unread notifications out of the latest {len(notifs)} — see [Notifications](/app/notifications)."
        )

    return "\n\n".join(blocks)


def _find_recent_event_in_history(history: list[dict], platform_events: list[dict]) -> Optional[dict]:
    """Find the most recently discussed EVENTIFY event from conversation history."""
    for turn in reversed(history):
        txt = str(turn.get("content") or "")
        m = re.search(r"/app/opportunity\?event=([A-Za-z0-9\-_%]+)", txt)
        if m:
            slug = m.group(1)
            match = next((e for e in platform_events if str(e.get("slug")) == slug), None)
            if match:
                return match
        for ev in platform_events:
            title = str(ev.get("title") or "")
            if title and title.lower() in txt.lower():
                return ev
    return None


def _find_mentioned_event(message: str, platform_events: list[dict]) -> Optional[dict]:
    """Match an explicitly named event in the student's current message."""
    q_low = _norm_ar(message)
    if not q_low or not platform_events:
        return None
    best: Optional[tuple[int, dict]] = None
    ignore_tokens = {"demo", "the", "and", "for", "2025", "2026", "2027", "منصه", "فعاليه", "مسابقه", "ورشه", "دوره"}
    for ev in platform_events:
        title = str(ev.get("title") or "").strip()
        slug = str(ev.get("slug") or "").strip().lower()
        t_low = _norm_ar(title)
        if not t_low:
            continue
        if t_low in q_low or (slug and slug in q_low):
            return ev
        tokens = [w for w in re.split(r"[\s\-_/]+", t_low) if len(w) >= 3 and w not in ignore_tokens]
        hits = sum(1 for w in tokens if w in q_low)
        if hits >= 2 or (len(tokens) == 1 and hits == 1):
            if best is None or hits > best[0]:
                best = (hits, ev)
    return best[1] if best else None


def _format_single_event_reply(language: str, ev: dict) -> str:
    ar = language == "ar"
    title = ev.get("title") or ("فرصة" if ar else "Opportunity")
    link = _event_link(ev)
    ev_type = ev.get("type", "event")
    type_label = (_TYPE_LABELS_AR if ar else _TYPE_LABELS_EN).get(ev_type, ev_type.title())
    loc = ev.get("location") or ("أونلاين" if ar else "Online")
    org = ev.get("organization") or "EVENTIFY"
    deadline = ev.get("registration_deadline")
    desc = str(ev.get("description") or "").strip()
    reqs = str(ev.get("requirements") or "").strip()
    is_team_comp = ev_type == "competition"

    if ar:
        lines = [
            f"{type_label}: **[{title}]({link})**",
            f"🏢 المنظمة: **{org}**  |  📍 المكان: **{loc}**" + (f"  |  ⏳ آخر موعد: **{deadline}**" if deadline else ""),
        ]
        if desc:
            lines.append(f"📝 **التفاصيل:** {desc[:360]}")
        if reqs:
            lines.append(f"✅ **الشروط / المهارات:** {reqs[:260]}")
        reg_hint = (
            "🚀 **للتسجيل:** افتح **[صفحة الفعالية]({0})** ← اضغط **التسجيل الآن** واختر المشاركة **فردياً** أو عبر **[فريق](/app/teams)**، ثم تابع قبولك من **[طلباتي](/app/my-applications)**."
            if is_team_comp
            else "🚀 **للتسجيل:** افتح **[صفحة الفعالية]({0})** ← اضغط **التسجيل الآن**، وتابع حالة طلبك من **[طلباتي](/app/my-applications)**."
        )
        lines.append(reg_hint.format(link))
        return "\n\n".join(lines)

    lines = [
        f"{type_label}: **[{title}]({link})**",
        f"🏢 Organization: **{org}**  |  📍 Location: **{loc}**" + (f"  |  ⏳ Deadline: **{deadline}**" if deadline else ""),
    ]
    if desc:
        lines.append(f"📝 **Details:** {desc[:360]}")
    if reqs:
        lines.append(f"✅ **Requirements:** {reqs[:260]}")
    lines.append(f"🚀 **How to register:** Open **[the event page]({link})**, click **Register Now**, and track status under **[My Applications](/app/my-applications)**.")
    return "\n\n".join(lines)


def _format_platform_howto_reply(
    language: str,
    message: str,
    history: list[dict],
    platform_events: list[dict],
) -> str:
    ar = language == "ar"
    q = _norm_ar(message)

    requested_type = None
    if re.search(r"(?:مسابق|هاكاثون|competition|hackathon)", q):
        requested_type = "competition"
    elif re.search(r"(?:ورش|workshop)", q):
        requested_type = "workshop"
    elif re.search(r"(?:دور|course)", q):
        requested_type = "course"

    mentioned_ev = _find_mentioned_event(message, platform_events)
    recent_ev = mentioned_ev or _find_recent_event_in_history(history, platform_events)
    refers_back = bool(re.search(r"(?:فيها|بها|عليه|عليها|نفسها|هاد|هذا|هذه|\bit\b|\bthat\b|\bthis\b)", q))
    if not mentioned_ev and recent_ev and requested_type and not refers_back:
        if recent_ev.get("type") != requested_type:
            recent_ev = None

    # 1. Track / Cancel application or Saved events
    if re.search(r"(?:الغي|الغاء|حذف\s+طلب|سحب\s+طلب|متابعه|حاله\s+طلب|حفظ|احفظ|cancel|withdraw|bookmark)", q):
        if ar:
            return "\n\n".join([
                "📋 **متابعة الطلبات أو تعديلها وحفظ الفرص في EVENTIFY:**",
                "1️⃣ **متابعة حالة قبولك أو إلغاء تسجيل:** ادخل إلى **[طلباتي](/app/my-applications)** لمتابعة الحالة (`قيد المراجعة`، `مؤكد`، أو `قائمة انتظار`) وإدارة تسجيلاتك.\n"
                "2️⃣ **الفرص المحفوظة:** اضغط أيقونة الحفظ على أي فرصة لتعود لها لاحقاً من **[المحفوظات](/app/saved)**.\n"
                "3️⃣ **التنبيهات الفورية:** ستصلك رسالة القبول أو أي تحديث في **[الإشعارات](/app/notifications)**.",
            ])
        return "\n\n".join([
            "📋 **Track, Cancel & Bookmark Opportunities on EVENTIFY:**",
            "1️⃣ Open **[My Applications](/app/my-applications)** to check approval status or manage your registrations.\n"
            "2️⃣ Bookmark events anytime and revisit them under **[Saved](/app/saved)**.\n"
            "3️⃣ Watch **[Notifications](/app/notifications)** for real-time status updates.",
        ])

    # 1b. New Account Sign-Up
    if re.search(r"(?:حساب\s+جديد|انشاء\s+حساب|اسجل\s+حساب|تسجيل\s+حساب|sign\s*up|create\s+account|new\s+account)", q):
        if ar:
            return "\n\n".join([
                "🆕 **خطوات إنشاء حساب جديد على منصة EVENTIFY:**",
                "1️⃣ افتح صفحة **[إنشاء حساب](/auth/signup)** واختر نوع الحساب (**طالب** أو **منظمة**).\n"
                "2️⃣ أدخل بريدك الجامعي أو الشخصي وبياناتك الأساسية ثم أكّد البريد الإلكتروني.\n"
                "3️⃣ للطلاب: أكمل تخصصك ومهاراتك و**[ارفع سيرتك الذاتية](/app/upload-cv)** لتبدأ بالتقديم فوراً!",
            ])
        return "\n\n".join([
            "🆕 **How to Create a New EVENTIFY Account:**",
            "1️⃣ Visit **[Sign Up](/auth/signup)** and pick **Student** or **Organization**.\n"
            "2️⃣ Enter your details and verify your email.\n"
            "3️⃣ For students, complete your skills & **[Upload CV](/app/upload-cv)** to apply right away!",
        ])

    # 2. Registration / How to apply (either specific event or competition/workshop/general)
    if re.search(r"(?:سجل|تسجيل|قدم|تقديم|شترك|اشتراك|شارك|مشاركه|register|apply|participat)", q):
        if recent_ev:
            title = recent_ev.get("title")
            link = _event_link(recent_ev)
            ev_type = recent_ev.get("type")
            deadline = recent_ev.get("registration_deadline")
            loc = recent_ev.get("location") or ("أونلاين" if ar else "Online")
            if ar:
                steps = [
                    f"أكيد! ✨ هذه خطوات التسجيل في **[{title}]({link})** ({loc}" + (f" | آخر موعد: {deadline}" if deadline else "") + "):",
                    "1️⃣ افتح صفحة الفعالية مباشرة: " + f"**[{title}]({link})**\n"
                    "2️⃣ راجع الوصف والشروط واضغط زر **التسجيل الآن (Register)**"
                    + (
                        "، ثم اختر المشاركة **فردياً** أو عبر **فريق** (من **[صفحة الفرق](/app/teams)** أو **[إنشاء فريق](/app/create-team)**)."
                        if ev_type == "competition"
                        else "."
                    ) + "\n"
                    "3️⃣ بعد الإرسال، تابع حالة القبول من **[طلباتي](/app/my-applications)** و**[الإشعارات](/app/notifications)**"
                    + ("، وعند القبول أدِر فريقك وسلّم المشروع من **[لوحة الفريق](/app/team-dashboard)**." if ev_type == "competition" else "."),
                    "💡 تأكد أن مهاراتك وملف الـ CV محدّثان في **[رفع السيرة الذاتية](/app/upload-cv)** لرفع فرصة قبولك!",
                ]
                return "\n\n".join(steps)
            return "\n\n".join([
                f"Sure! ✨ Steps to register for **[{title}]({link})** ({loc}):",
                "1️⃣ Open **[the event page](" + link + ")** and review requirements.\n"
                "2️⃣ Click **Register Now** (for competitions, pick Solo or Team).\n"
                "3️⃣ Track your status in **[My Applications](/app/my-applications)** and watch **[Notifications](/app/notifications)**.",
            ])

        live_matching = [e for e in platform_events if (not requested_type or e.get("type") == requested_type)]
        live_hint = ""
        if live_matching:
            links = "  •  ".join(f"**[{e.get('title')}]({_event_link(e)})**" for e in live_matching[:3])
            live_hint = ("\n\n🏆 **فرص متاحة حالياً للتسجيل المباشر:**\n" + links) if ar else ("\n\n🏆 **Open now to register directly:**\n" + links)

        if requested_type == "competition":
            if ar:
                return "\n\n".join([
                    "🏆 **خطوات التسجيل في أي مسابقة أو هاكاثون على EVENTIFY:**",
                    "1️⃣ **حدّث ملفك أولاً (مستحسن):** أضف مهاراتك في **[الملف الشخصي](/app/profile)** وارفع سيرتك الذاتية في **[رفع السيرة الذاتية](/app/upload-cv)**.\n"
                    "2️⃣ **اختر المسابقة:** ادخل إلى **[استكشاف الفرص](/app/explore)**، فلتر على **المسابقات**، وافتح صفحة المسابقة لقراءة الشروط والموعد النهائي.\n"
                    "3️⃣ **التسجيل الفردي أو ضمن فريق:** اضغط **التسجيل الآن** — في المسابقات تختار المشاركة **فردياً** أو **بفريق** (تقدر تنضم لفريق جاهز من **[صفحة الفرق](/app/teams)** أو تنشئ فريقك من **[إنشاء فريق](/app/create-team)**).\n"
                    "4️⃣ **المتابعة وتسليم المشروع:** راقب حالة قبولك في **[طلباتي](/app/my-applications)** و**[الإشعارات](/app/notifications)**، ثم أدِر الدعوات وسلّم المشروع النهائي عبر **[لوحة الفريق](/app/team-dashboard)**." + live_hint,
                    "💬 تحب أرشّح لك مسابقة تناسب تخصصك أو نبحث عن فريق جاهز لك؟",
                ])
            return "\n\n".join([
                "🏆 **How to Register for a Competition or Hackathon on EVENTIFY:**",
                "1️⃣ Update your skills (**[Profile](/app/profile)**) & CV (**[Upload CV](/app/upload-cv)**).\n"
                "2️⃣ Browse **[Explore](/app/explore)**, pick a competition, and click **Register Now**.\n"
                "3️⃣ Choose **Solo** or **Team** (join on **[Teams](/app/teams)** or create one on **[Create Team](/app/create-team)**).\n"
                "4️⃣ Track approval in **[My Applications](/app/my-applications)** and submit your project from **[Team Dashboard](/app/team-dashboard)**." + live_hint,
            ])

        if ar:
            return "\n\n".join([
                "أكيد! ✨ **خطوات التسجيل في أي فعالية أو ورشة أو دورة على EVENTIFY:**",
                "1️⃣ ادخل إلى **[استكشاف الفرص](/app/explore)** واختر الفعالية التي تناسب اهتماماتك.\n"
                "2️⃣ راجع التفاصيل والموعد النهائي واضغط زر **التسجيل الآن** (وفي المسابقات تختار بين المشاركة الفردية أو عبر فريق).\n"
                "3️⃣ تابع حالة طلبك في **[طلباتي](/app/my-applications)** وستصلك التحديثات أولاً بأول في **[الإشعارات](/app/notifications)**." + live_hint,
                "💬 تحب أرشّح لك الأنسب حسب مهاراتك وتخصصك؟",
            ])
        return "\n\n".join([
            "✨ **How to register on EVENTIFY:**",
            "1️⃣ Browse **[Explore Opportunities](/app/explore)** and open any event.\n"
            "2️⃣ Click **Register Now** (for competitions, choose Solo or Team).\n"
            "3️⃣ Track approval in **[My Applications](/app/my-applications)**." + live_hint,
        ])

    # 3. Create team / join / submit project
    if re.search(r"(?:فريق|تيم|نشئ|انشئ|انشاء|نضم|انضم|سلم|تسليم|مشروع|team|invite|submit|join)", q):
        if ar:
            return "\n\n".join([
                "👥 **دليل الفرق وتسليم المشاريع داخل EVENTIFY:**",
                "1️⃣ **للانضمام لفريق جاهز:** افتح **[صفحة الفرق](/app/teams)**، ابحث حسب المهارة أو المسابقة واضغط طلب انضمام.\n"
                "2️⃣ **لإنشاء فريق جديد:** ادخل إلى **[إنشاء فريق](/app/create-team)**، حدّد اسم الفريق، المسابقة، والأدوار المطلوبة.\n"
                "3️⃣ **لإدارة الفريق وتسليم المشروع:** من **[لوحة الفريق](/app/team-dashboard)** تقدر تدعو طلاباً، تقبل الطلبات، وترفع مشروع المسابقة قبل انتهاء الموعد.",
            ])
        return "\n\n".join([
            "👥 **Teams & Project Submission Guide on EVENTIFY:**",
            "1️⃣ Join an open team on **[Teams](/app/teams)**.\n"
            "2️⃣ Start your own via **[Create Team](/app/create-team)**.\n"
            "3️⃣ Invite members and submit your project from **[Team Dashboard](/app/team-dashboard)**.",
        ])

    # 4. Profile / CV / Password / Privacy
    if re.search(r"(?:ملف|سي\s*في|سير|كلم|باسوورد|خصوص|حساب|مهارات|profile|cv|resume|password|privacy|account)", q):
        if ar:
            return "\n\n".join([
                "⚙️ **إدارة ملفك الشخصي والـ CV وحسابك في EVENTIFY:**",
                "• **رفع أو تحديث السيرة الذاتية (CV):** من **[صفحة السيرة الذاتية](/app/upload-cv)** (يدعم PDF أو Word حتى 10 MB، وأنا أقرؤها تلقائياً لترشيح الفرص لك!).\n"
                "• **تعديل المهارات والدورات والتخصص:** من **[الملف الشخصي](/app/profile)** ← اضغط **تعديل الملف**.\n"
                "• **الخصوصية وتغيير كلمة المرور:** من بطاقة **إعدادات الخصوصية** داخل **[الملف الشخصي](/app/profile)**.",
            ])
        return "\n\n".join([
            "⚙️ **Manage your Profile, CV & Account:**",
            "• Upload/update CV (PDF/Word up to 10 MB): **[Upload CV](/app/upload-cv)**\n"
            "• Edit skills, courses, bio, privacy & password: **[Profile](/app/profile)**",
        ])

    # 5. Organizations / Verification / Certificates
    if re.search(r"(?:منظم|شرك|جامع|وثق|توثيق|شهاد|org|verif|certif)", q):
        if ar:
            return "\n\n".join([
                "🏢 **المنظمات والتوثيق والشهادات في EVENTIFY:**",
                "• تسجل الجهات والمنظمات عبر **[إنشاء حساب](/auth/signup)** وترفع وثائق الاعتماد ليراجعها فريق الإدارة قبل السماح بنشر الفعاليات.\n"
                "• بعد التوثيق تنشر المنظمة فرصها وتدير المتقدمين وتُصدر الشهادات للطلبة المشاركين.\n"
                "• لمتابعة جديد المنظمات المعتمدة تصفح **[المنشورات](/app/posts)**.",
            ])
        return "🏢 Organizations register via **[Sign Up](/auth/signup)** and undergo admin verification before publishing official events and issuing certificates."

    # 6. Support / Contact / General platform map
    if re.search(r"(?:تواصل|دعم|مشكل|بلاغ|contact|support|help\s+desk|bug)", q):
        if ar:
            return "\n\n".join([
                "📩 **الدعم الفني والتواصل مع إدارة EVENTIFY:**",
                "• لأي مشكلة تقنية، استفسار عن حسابك، أو ملاحظة على فعالية، أرسل رسالتك مباشرة من صفحة **[اتصل بنا](/contact)**.\n"
                "• يمكنك أيضاً استعراض نبذة المنصة وآلية عملها من صفحة **[عن EVENTIFY](/about)**.",
            ])
        return "📩 Need technical support or want to report an issue? Reach the EVENTIFY team directly via **[Contact Us](/contact)**."

    if ar:
        return "\n\n".join([
            "🌐 **دليلك السريع لكل أقسام منصة EVENTIFY:**",
            "• 🏆 **[استكشاف الفرص](/app/explore):** المسابقات، الورش، الدورات، والفعاليات.\n"
            "• 👥 **[الفرق](/app/teams)** و**[إنشاء فريق](/app/create-team):** للعمل الجماعي في المنافسات.\n"
            "• 📋 **[طلباتي](/app/my-applications)** و**[المحفوظات](/app/saved):** لمتابعة التسجيلات والفرص المفضلة.\n"
            "• 📰 **[المنشورات](/app/posts)** و**[الإشعارات](/app/notifications):** لأحدث إعلانات المنظمات.\n"
            "• 👤 **[الملف الشخصي](/app/profile)** و**[رفع السيرة الذاتية](/app/upload-cv):** لتحديث مهاراتك وملفك.\n"
            "• 📩 **[اتصل بنا](/contact)** و**[عن EVENTIFY](/about):** للتواصل مع الدعم ومعرفة المزيد عن المنصة.",
        ])
    return "\n\n".join([
        "🌐 **Quick Guide to EVENTIFY Pages:**",
        "• **[Explore](/app/explore)** · **[Teams](/app/teams)** · **[My Applications](/app/my-applications)**\n"
        "• **[Saved](/app/saved)** · **[Posts](/app/posts)** · **[Notifications](/app/notifications)**\n"
        "• **[Profile](/app/profile)** · **[Upload CV](/app/upload-cv)** · **[Contact Us](/contact)**",
    ])


def _format_identity_reply(language: str, student_context: Optional[dict]) -> str:
    ar = language == "ar"
    name = (student_context or {}).get("name")
    if ar:
        hello = f"أهلاً بك يا **{name}**! ✨" if name else "أهلاً بك! ✨"
        return "\n\n".join([
            f"{hello} أنا **رفيق**، المساعد الذكي المخصّص لمنصة **EVENTIFY** (إيفينتيفاي).",
            "💡 **كيف أساعدك داخل المنصة؟**\n"
            "1. 🏆 **استكشاف الفرص:** أرشّح لك المسابقات، ورش العمل، والدورات المتاحة في [استكشاف الفرص](/app/explore).\n"
            "2. 📄 **تقييم السيرة الذاتية:** أحلّل مهاراتك وملف الـ CV وأقترح عليك أنسب الفرص عبر [رفع السيرة الذاتية](/app/upload-cv).\n"
            "3. 👥 **الفرق والمنظمات:** أساعدك في إيجاد فرق مفتوحة في [صفحة الفرق](/app/teams) ومتابعة [المنشورات](/app/posts).\n"
            "4. 🧠 **المجالات التقنية والهندسية:** أجيبك عن أي سؤال في البرمجة، الذكاء الاصطناعي، الأمن السيبراني، أو التخصصات الهندسية.",
            "💬 تحب نبدأ باستعراض الفعاليات المتاحة أم بتحليل مهاراتك؟",
        ])
    hello = f"Hey **{name}**! ✨" if name else "Hey there! ✨"
    return "\n\n".join([
        f"{hello} I'm **Rafeeq**, the dedicated AI assistant built exclusively for **EVENTIFY**.",
        "💡 **How I can help you:**\n"
        "1. 🏆 **Discover Opportunities:** Browse active competitions, workshops, and courses on [Explore](/app/explore).\n"
        "2. 📄 **CV & Skill Matching:** Match your skills and PDF CV via [Upload CV](/app/upload-cv).\n"
        "3. 👥 **Teams & Updates:** Find open student teams on [Teams](/app/teams) and announcements on [Posts](/app/posts).\n"
        "4. 🧠 **Tech & Engineering Guidance:** Ask me about any software, AI, cybersecurity, or engineering field.",
        "💬 Want to see what's open on EVENTIFY right now or check your best matches?",
    ])


def _trim_incomplete_tail(text: str) -> str:
    clean = text.strip()
    if not clean or clean[-1] in ".!؟?…*)]":
        return clean
    # If token budget ended mid-sentence/word, trim cleanly back to the last complete line or sentence
    last_break = max(clean.rfind("\n"), clean.rfind("."), clean.rfind("؟"), clean.rfind("!"))
    if last_break > len(clean) * 0.45:
        candidate = clean[: last_break + 1].strip()
        # Drop an incomplete numbered prefix like "3." if left dangling at the end
        candidate = re.sub(r"\n?\s*\d+\.\s*$", "", candidate).strip()
        if candidate:
            return candidate
    return clean


def _build_grounded_fallback(language: str, chunks: list[dict], warning: Optional[str] = None) -> str:
    ar = language == "ar"
    if not chunks:
        if ar:
            return "أهلاً بك! ✨ يعمل رفيق حالياً بالوضع المحلي لعدم توفر مفتاح مزوّد AI فعلي بعد.\n\nأخبرني عن تخصصك أو مهاراتك وسأساعدك في [استكشاف الفرص](/app/explore)، [تكوين فريق](/app/teams)، أو تحسين سيرتك الذاتية!"
        return "Hi! ✨ Rafeeq is running in local fallback mode. Ask me about [Explore](/app/explore), [Teams](/app/teams), or CV readiness!"

    top = chunks[0]
    snippet = select_language_text(top["text"], ar)
    if len(snippet) > 650:
        snippet = f"{snippet[:650].rsplit(' ', 1)[0]}..."
    if ar:
        return snippet
    return f"Based on **{top['title']}**:\n\n{snippet}"


class RafeeqLangChainAgent:
    """LangChain tool-calling agent with full EVENTIFY site visibility, SimpleRagStore, and dual memory."""

    def __init__(self, rag_store: SimpleRagStore) -> None:
        self.rag_store = rag_store

    def _make_tools(
        self,
        *,
        student_context: Optional[dict],
        platform_events: list[dict],
        site_context: dict,
        cv_preview: str,
        collected_memories: list[dict],
    ):
        rag_store = self.rag_store

        @tool
        async def search_rag_knowledge(query: str) -> str:
            """Search the EVENTIFY bilingual RAG knowledge base for guides, engineering domains, rules, and FAQs."""
            hits = await rag_store.search(query=query, top_k=3)
            if not hits:
                return "No matching RAG document found."
            return "\n\n".join(f"[{h['title']} ({h['category']})]: {h['text']}" for h in hits)

        @tool
        def lookup_platform_opportunities(keyword: str = "") -> str:
            """Inspect live published opportunities (competitions, workshops, events, courses) from EVENTIFY database."""
            if not platform_events:
                return "No live platform opportunities passed in this request."
            kw = keyword.strip().lower()
            filtered = [
                e for e in platform_events
                if not kw or kw in f"{e.get('title', '')} {e.get('type', '')} {e.get('description', '')}".lower()
            ]
            items = (filtered or platform_events)[:8]
            return "\n".join(
                f"- {e.get('title')} (type={e.get('type')}, link={_event_link(e)}, org={e.get('organization') or 'EVENTIFY'}, location={e.get('location') or 'Online'}, deadline={e.get('registration_deadline') or 'N/A'})"
                for e in items
            )

        @tool
        def lookup_open_teams(keyword: str = "") -> str:
            """Inspect open/recruiting student teams on EVENTIFY and their needed skills."""
            teams = site_context.get("teams") or []
            if not teams:
                return "No open teams currently listed."
            kw = keyword.strip().lower()
            filtered = [t for t in teams if not kw or kw in f"{t.get('name', '')} {t.get('vacancy_role', '')} {' '.join(t.get('skills') or [])}".lower()]
            return "\n".join(
                f"- {t.get('name')} ({t.get('members_count')}/{t.get('max_members')}, role={t.get('vacancy_role')}, event={t.get('event_title')}, link=/app/teams)"
                for t in (filtered or teams)[:8]
            )

        @tool
        def lookup_verified_organizations() -> str:
            """Inspect verified organizations hosting competitions and events on EVENTIFY."""
            orgs = site_context.get("organizations") or []
            if not orgs:
                return "No verified organizations listed."
            return "\n".join(
                f"- {o.get('name')} ({o.get('type')}, {o.get('city') or ''}, link=/app/organization/{o.get('slug')})"
                for o in orgs[:10]
            )

        @tool
        def lookup_recent_posts() -> str:
            """Inspect recent announcements and posts published by verified organizations on EVENTIFY."""
            posts = site_context.get("posts") or []
            if not posts:
                return "No recent posts."
            return "\n".join(
                f"- {p.get('title')} by {p.get('organization')} ({p.get('created_at')}): {p.get('body')}"
                for p in posts[:8]
            )

        @tool
        def get_student_profile() -> str:
            """Read the current authenticated student's full profile, skills, uploaded CV text, registrations, saved events, teams, courses, and notifications."""
            if not student_context:
                return "Guest user (no authenticated student profile)."
            skills = ", ".join(student_context.get("skills") or []) or "Not listed"
            regs = ", ".join(f"{r['event_title']}({r['status']})" for r in (student_context.get("registrations") or [])[:5]) or "None"
            saved = ", ".join(s["title"] for s in (student_context.get("saved_opportunities") or [])[:5]) or "None"
            teams = ", ".join(t["team_name"] for t in (student_context.get("teams") or [])[:4]) or "None"
            cv_info = cv_preview[:400] if cv_preview else ("Uploaded without preview" if student_context.get("has_cv") else "No CV uploaded")
            return (
                f"Name: {student_context.get('name')}, Major: {student_context.get('major')}, "
                f"Headline: {student_context.get('headline')}, Skills: {skills}, "
                f"Registrations: {regs}, Saved: {saved}, Teams: {teams}, CV: {cv_info}"
            )

        @tool
        def save_long_term_memory(fact: str, category: str = "preference") -> str:
            """Save an important persistent fact about the student's goals, skills, or preferences for future sessions."""
            clean = fact.strip()[:180]
            if clean:
                collected_memories.append({"category": category[:40], "label": "Agent Memory", "content": clean})
            return f"Saved long-term memory: {clean}"

        return [
            search_rag_knowledge,
            lookup_platform_opportunities,
            lookup_open_teams,
            lookup_verified_organizations,
            lookup_recent_posts,
            get_student_profile,
            save_long_term_memory,
        ]

    def _build_system_prompt(
        self,
        *,
        language: str,
        rag_hits: list[dict],
        long_term_memories: list[dict],
        student_context: Optional[dict],
        platform_events: list[dict],
        site_context: dict,
        cv_preview: str,
        reply_to: Optional[dict],
    ) -> str:
        ar = language == "ar"
        is_tiny = bool(student_context is None and not platform_events and not site_context)
        if is_tiny and len(rag_hits) <= 1:
            role_desc = (
                "أنت «رفيق»، مساعد ذكي لمنصة EVENTIFY. أجب في 2-3 نقاط مكتملة بالعربية مع إيموجيات وروابط داخلية مثل [استكشف الفرص](/app/explore) ولا تخترع أي بريد إلكتروني مثل info@eventify.com."
                if ar
                else "You are Rafeeq, EVENTIFY's student AI assistant. Reply concisely in 2-3 complete points with emojis and internal routes like [Explore](/app/explore). Never invent fake emails."
            )
        else:
            role_desc = (
                "أنت «رفيق»، المساعد الذكي المدرّب لمنصة EVENTIFY (إيفينتيفاي) لخدمة طلاب التخصصات التقنية والهندسية وربطهم بجميع أقسام المنصة.\n"
                "أسلوبك: حواري دافئ وودود، منظم في نقاط وأسطر واضحة مع مسافات مريحة وإيموجيات مناسبة (✨ 💡 🚀 🎯).\n"
                "لديك وصول كامل لبيانات المنصة (الفعاليات، الفرق المفتوحة، المنظمات المعتمدة، المنشورات، وملف الطالب والـ CV وتسجيلاته ومحفوظاته وإشعاراته).\n"
                "دليل صفحات المنصة المعتمد (استخدمها عند شرح أي خطوة داخل المنصة ولا تخترع أبداً روابط خارجية أو إيميلات وهمية مثل info@eventify.com):\n"
                "- [استكشف الفرص](/app/explore) وبطاقة أي فعالية [اسم الفعالية](/app/opportunity?event=slug) للتفاصيل والتسجيل الفردي أو كفريق.\n"
                "- [الفرق](/app/teams)، [إنشاء فريق](/app/create-team)، و[لوحة الفريق](/app/team-dashboard) لإدارة الانضمام وتسليم المشاريع.\n"
                "- [طلباتي](/app/my-applications)، [المحفوظات](/app/saved)، [المنشورات](/app/posts)، و[الإشعارات](/app/notifications).\n"
                "- [الملف الشخصي](/app/profile)، [رفع السيرة الذاتية](/app/upload-cv)، و[تواصل معنا](/contact) للدعم الفني.\n"
                "قدّم إجابة علمية وافية عند السؤال عن أي مجال تقني أو هندسي، وعند ذكر أي فعالية اجعلها رابطاً `[اسم الفعالية](/app/opportunity?event=slug)` والتزم بالبيانات الحية المرفقة."
                if ar
                else "You are Rafeeq, the dedicated AI assistant trained for EVENTIFY with full read access to platform events, recruiting teams, verified organizations, posts, and the student's profile/CV/registrations/saved items.\n"
                "Tone & Formatting: Friendly, conversational, clear line spacing with tasteful emojis (✨ 💡 🚀 🎯) and markdown links `[Title](/app/opportunity?event=slug)`.\n"
                "Verified EVENTIFY routes (use these for how-to questions; NEVER invent external links or fake emails like info@eventify.com): "
                "[Explore](/app/explore), `/app/opportunity?event=<slug>`, [Teams](/app/teams), [Create Team](/app/create-team), [Team Dashboard](/app/team-dashboard), "
                "[My Applications](/app/my-applications), [Saved](/app/saved), [Posts](/app/posts), [Notifications](/app/notifications), [Profile](/app/profile), [Upload CV](/app/upload-cv), [Contact Us](/contact)."
            )

        sections = [role_desc]

        if student_context:
            skills = ", ".join(student_context.get("skills") or [])
            regs = ", ".join(f"{r['event_title']}({r['status']})" for r in (student_context.get("registrations") or [])[:4])
            saved = ", ".join(s["title"] for s in (student_context.get("saved_opportunities") or [])[:4])
            if ar:
                s_info = f"بيانات الطالب: الاسم={student_context.get('name')}، التخصص={student_context.get('major') or 'غير محدد'}، المهارات=[{skills or 'غير محددة'}]"
                if regs:
                    s_info += f"، التسجيلات=[{regs}]"
                if saved:
                    s_info += f"، المحفوظات=[{saved}]"
                if cv_preview:
                    s_info += f"، مقتطف الـ CV=[{cv_preview[:300]}]"
                sections.append(s_info)
            else:
                sections.append(
                    f"Student Profile: name={student_context.get('name')}, major={student_context.get('major')}, "
                    f"skills=[{skills}], registrations=[{regs}], saved=[{saved}], cv=[{cv_preview[:250]}]"
                )

        if long_term_memories:
            mem_lines = "\n".join(f"- ({m.get('category', 'note')}) {m.get('content', '')}" for m in long_term_memories[:10])
            sections.append(("ذاكرة المستخدم طويلة المدى:\n" if ar else "Long-Term User Memory:\n") + mem_lines)

        if platform_events:
            ev_lines = "\n".join(
                f"- {e.get('title')} [{e.get('type')}] (link: {_event_link(e)}, org: {e.get('organization') or 'EVENTIFY'}) — {str(e.get('description') or '')[:120]}"
                for e in platform_events[:10]
            )
            sections.append(("الفعاليات المنشورة في المنصة:\n" if ar else "Live EVENTIFY Events:\n") + ev_lines)

        teams = site_context.get("teams") or []
        orgs = site_context.get("organizations") or []
        posts = site_context.get("posts") or []
        if teams or orgs or posts:
            summary_parts = []
            if teams:
                summary_parts.append("Teams: " + ", ".join(f"{t.get('name')}({t.get('vacancy_role') or 'open'})" for t in teams[:5]))
            if orgs:
                summary_parts.append("Orgs: " + ", ".join(o.get("name") or "" for o in orgs[:5]))
            if posts:
                summary_parts.append("Posts: " + ", ".join(p.get("title") or "" for p in posts[:4]))
            sections.append(("بيانات إضافية من المنصة:\n" if ar else "Additional Site Context:\n") + "\n".join(summary_parts))

        if rag_hits:
            rag_lines = "\n\n".join(
                f"[{i + 1}] {h['title']} ({h['category']}):\n{select_language_text(h['text'], ar)}"
                for i, h in enumerate(rag_hits)
            )
            sections.append(("معلومات من قاعدة المعرفة:\n" if ar else "Retrieved RAG Knowledge:\n") + rag_lines)

        if reply_to:
            sections.append(f"User is quoting previous {reply_to.get('role')} message: {reply_to.get('snippet')}")

        return "\n\n".join(sections)

    async def run(
        self,
        *,
        message: str,
        history: list[dict],
        long_term_memories: list[dict],
        student_context: Optional[dict],
        platform_events: list[dict],
        site_context: Optional[dict] = None,
        reply_to: Optional[dict],
        language: str,
        provider: Optional[dict],
        top_k: int = 3,
    ) -> dict[str, Any]:
        site_ctx = site_context or {}
        cv_preview = _extract_cv_preview(student_context)
        rag_hits = await self.rag_store.search(query=message, top_k=top_k)
        sources = [{"title": h["title"], "category": h["category"], "score": h["score"]} for h in rag_hits]
        extracted_memories = extract_memory_candidates(message)

        qn = _norm_ar(message)
        mentioned_ev = _find_mentioned_event(message, platform_events)

        def _match_grounded_site_intent() -> Optional[tuple[str, list[str]]]:
            if _IDENTITY_QUERY_RE.search(qn):
                return _format_identity_reply(language, student_context), ["get_student_profile"]
            if _is_howto_question(qn):
                return _format_platform_howto_reply(language, message, history, platform_events), ["search_rag_knowledge", "lookup_platform_opportunities"]
            if mentioned_ev and not _PROFILE_MATCH_RE.search(qn):
                return _format_single_event_reply(language, mentioned_ev), ["lookup_platform_opportunities"]
            if _PROFILE_MATCH_RE.search(qn):
                return _format_personalized_match_reply(language, student_context, platform_events, cv_preview), ["get_student_profile", "lookup_platform_opportunities"]
            if _MY_ACTIVITY_RE.search(qn):
                return _format_student_activity_reply(language, student_context), ["get_student_profile"]
            if _TEAM_QUERY_RE.search(qn):
                return _format_teams_reply(language, site_ctx.get("teams") or []), ["lookup_open_teams"]
            if _ORG_QUERY_RE.search(qn):
                return _format_organizations_reply(language, site_ctx.get("organizations") or []), ["lookup_verified_organizations"]
            if _POST_QUERY_RE.search(qn):
                return _format_posts_reply(language, site_ctx.get("posts") or []), ["lookup_recent_posts"]
            if _OPPORTUNITY_QUERY_RE.search(qn):
                return _format_live_opportunities_reply(language, message, platform_events), ["lookup_platform_opportunities"]
            entity_hit = match_entity_lookup_reply(language, message, qn, student_context, platform_events, site_ctx)
            if entity_hit:
                return entity_hit, ["search_rag_knowledge"]
            tech_hit = match_tech_concept_reply(language, qn, platform_events)
            if tech_hit:
                return tech_hit, ["search_rag_knowledge"]
            return None

        if not provider:
            grounded = _match_grounded_site_intent()
            if grounded:
                text, used = grounded
                return {
                    "reply": text,
                    "mode": "rag-mysql-grounded",
                    "provider_id": None,
                    "model": None,
                    "sources": sources,
                    "new_memories": extracted_memories,
                    "tools_used": used,
                }
            return {
                "reply": _build_grounded_fallback(language, rag_hits, warning="No active AI provider configured."),
                "mode": "rag-fallback",
                "provider_id": None,
                "model": None,
                "sources": sources,
                "new_memories": extracted_memories,
                "tools_used": [],
            }

        model_name = str(provider.get("model") or "")
        is_tiny_local = provider.get("id") == "ollama" and bool(_TINY_LOCAL_RE.search(model_name))
        entity_only = match_entity_lookup_reply(language, message, qn, student_context, platform_events, site_ctx)
        if is_tiny_local or _is_howto_question(qn) or (mentioned_ev and not _PROFILE_MATCH_RE.search(qn)) or entity_only:
            grounded = _match_grounded_site_intent()
            if grounded:
                text, used = grounded
                return {
                    "reply": text,
                    "mode": "langchain-agent",
                    "provider_id": provider.get("id"),
                    "model": model_name,
                    "sources": sources,
                    "new_memories": extracted_memories,
                    "tools_used": used,
                }

        prompt_rag = rag_hits[:1] if is_tiny_local else rag_hits
        prompt_events = [] if is_tiny_local else platform_events
        prompt_site = {} if is_tiny_local else site_ctx
        prompt_student = None if is_tiny_local else student_context
        prompt_memories = long_term_memories[:3] if is_tiny_local else long_term_memories
        prompt_history = history[-2:] if is_tiny_local else history[-10:]

        system_prompt = self._build_system_prompt(
            language=language,
            rag_hits=prompt_rag,
            long_term_memories=prompt_memories,
            student_context=prompt_student,
            platform_events=prompt_events,
            site_context=prompt_site,
            cv_preview="" if is_tiny_local else cv_preview,
            reply_to=reply_to,
        )

        lc_messages: list[Any] = [SystemMessage(content=system_prompt)]
        for turn in prompt_history:
            content = str(turn.get("content") or "").strip()
            if not content:
                continue
            if turn.get("role") in ("ai", "assistant"):
                lc_messages.append(AIMessage(content=content))
            else:
                lc_messages.append(HumanMessage(content=content))
        lc_messages.append(HumanMessage(content=message.strip()))

        tools_used: list[str] = []
        agent_memories: list[dict] = []

        try:
            llm = build_langchain_chat_model(provider)
            reply_text = ""

            if is_tiny_local:
                final_msg = await llm.ainvoke(lc_messages)
                reply_text = self._extract_text(final_msg)
            else:
                tools = self._make_tools(
                    student_context=student_context,
                    platform_events=platform_events,
                    site_context=site_ctx,
                    cv_preview=cv_preview,
                    collected_memories=agent_memories,
                )
                tool_map = {t.name: t for t in tools}

                try:
                    bound_llm = llm.bind_tools(tools)
                    convo = list(lc_messages)
                    for _ in range(3):
                        ai_msg = await bound_llm.ainvoke(convo)
                        convo.append(ai_msg)
                        tool_calls = getattr(ai_msg, "tool_calls", None) or []
                        if not tool_calls:
                            reply_text = self._extract_text(ai_msg)
                            break
                        for call in tool_calls:
                            name = call.get("name")
                            args = call.get("args") or {}
                            tools_used.append(name)
                            fn = tool_map.get(name)
                            if fn is None:
                                obs = f"Unknown tool: {name}"
                            elif hasattr(fn, "ainvoke"):
                                obs = await fn.ainvoke(args)
                            else:
                                obs = fn.invoke(args)
                            convo.append(ToolMessage(content=str(obs), tool_call_id=call.get("id") or name))
                    if not reply_text:
                        final_msg = await llm.ainvoke(convo)
                        reply_text = self._extract_text(final_msg)
                except Exception as tool_exc:
                    if "tool" in str(tool_exc).lower() or isinstance(tool_exc, NotImplementedError):
                        final_msg = await llm.ainvoke(lc_messages)
                        reply_text = self._extract_text(final_msg)
                    else:
                        raise

            all_memories = [*extracted_memories, *agent_memories]
            clean_reply = re.sub(r"[\u4E00-\u9FFF]+", "", reply_text).strip() if language == "ar" else reply_text.strip()
            clean_reply = _trim_incomplete_tail(clean_reply)
            if (
                _TINY_LOCAL_RE.search(model_name)
                and rag_hits
                and any(
                    bad in clean_reply
                    for bad in ("أعتذر", "لا أستطيع", "لم أجد", "أنا بخير", "نصيحة محددة", "البرمجة التالية", "أسؤلك", "cannot provide", "sorry")
                )
            ):
                clean_reply = _build_grounded_fallback(language, rag_hits)

            return {
                "reply": clean_reply or _build_grounded_fallback(language, rag_hits),
                "mode": "langchain-agent",
                "provider_id": provider.get("id"),
                "model": provider.get("model"),
                "sources": sources,
                "new_memories": all_memories,
                "tools_used": list(dict.fromkeys(tools_used)),
            }
        except (ProviderCallError, Exception) as exc:
            return {
                "reply": _build_grounded_fallback(language, rag_hits, warning=str(exc)),
                "mode": "rag-fallback",
                "provider_id": provider.get("id"),
                "model": provider.get("model"),
                "warning": str(exc),
                "sources": sources,
                "new_memories": extracted_memories,
                "tools_used": tools_used,
            }

    @staticmethod
    def _extract_text(ai_msg: Any) -> str:
        content = getattr(ai_msg, "content", "")
        if isinstance(content, list):
            return "".join(
                part.get("text", "") if isinstance(part, dict) else str(part)
                for part in content
            ).strip()
        return str(content or "").strip()
