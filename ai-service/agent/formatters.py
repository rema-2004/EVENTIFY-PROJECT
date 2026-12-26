"""Deterministic response formatters, CV preview cache, and grounded RAG fallbacks for Rafeeq."""
import base64
import hashlib
import random
import re
from typing import Optional

from agent.guardrails import _first_name, _infer_user_gender, _norm_ar
from rag.loader import extract_text_from_bytes
from rag.text_utils import expand_query_tokens, select_language_text, tokenize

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


_CV_TEXT_CACHE: dict[str, str] = {}
_CV_TEXT_CACHE_MAX = 128


def _extract_cv_preview(student_context: Optional[dict]) -> str:
    if not student_context:
        return ""
    b64 = student_context.get("cv_file_b64")
    if not b64:
        return ""
    cache_key = hashlib.sha256(str(b64).encode("utf-8")).hexdigest()
    cached = _CV_TEXT_CACHE.get(cache_key)
    if cached is not None:
        return cached
    try:
        raw = base64.b64decode(b64)
        filename = student_context.get("cv_name") or "cv.pdf"
        text = extract_text_from_bytes(filename, raw)
        cleaned = re.sub(r"\s+", " ", text).strip()[:2400]
        if len(_CV_TEXT_CACHE) >= _CV_TEXT_CACHE_MAX:
            _CV_TEXT_CACHE.pop(next(iter(_CV_TEXT_CACHE)), None)
        _CV_TEXT_CACHE[cache_key] = cleaned
        return cleaned
    except Exception:
        return ""


def _pick_varied_greeting(language: str, student_context: Optional[dict], gender: Optional[str] = None) -> str:
    fn = _first_name(student_context)
    g = gender or _infer_user_gender(student_context)
    is_fem = g == "female"
    if language == "ar":
        if fn and is_fem:
            options = [
                f"أهلاً **{fn}**! أنا بخير والحمد لله، كيف حالكِ؟ جاهز لمساعدتكِ اليوم — بماذا نبدأ؟",
                f"مرحباً **{fn}**! كل الأمور تمام، كيف يمكنني مساعدتكِ اليوم في EVENTIFY؟",
                f"أهلاً **{fn}**! جاهز لمساعدتكِ خطوة بخطوة — هل نبحث عن فعاليات جديدة أم نراجع ملفكِ الشخصي؟",
                f"يسعد أوقاتكِ يا **{fn}**! الأمور ممتازة، أخبريني إن كنتِ تودين استكشاف الفرص المتاحة أو متابعة فرقكِ.",
                f"حياكِ الله **{fn}**! ما الذي ترغبين في العمل عليه اليوم داخل EVENTIFY؟",
            ]
        elif fn:
            options = [
                f"أهلاً **{fn}**! أنا بخير والحمد لله، كيف حالك؟ جاهز لمساعدتك اليوم — بماذا نبدأ؟",
                f"مرحباً **{fn}**! كل الأمور تمام، كيف يمكنني مساعدتك اليوم في EVENTIFY؟",
                f"أهلاً **{fn}**! جاهز لمساعدتك خطوة بخطوة — هل نبحث عن فعاليات جديدة أم نراجع ملفك الشخصي؟",
                f"يسعد أوقاتك يا **{fn}**! الأمور ممتازة، أخبرني إن كنت تود استكشاف الفرص المتاحة أو متابعة فرقك.",
                f"حياك الله **{fn}**! ما الذي ترغب في العمل عليه اليوم داخل EVENTIFY؟",
            ]
        elif is_fem:
            options = [
                "أهلاً بكِ! أنا بخير والحمد لله — بماذا تحبين أن نبدأ اليوم؟",
                "مرحباً! الأمور تمام، جاهز لمساعدتكِ في أي فعالية أو فكرة داخل المنصة.",
                "يسعد أوقاتكِ! هل نبحث عن فرص جديدة أم نجهز ملفكِ وفريقكِ؟",
            ]
        else:
            options = [
                "أهلاً بك! أنا بخير والحمد لله — بماذا تحب أن نبدأ اليوم؟",
                "مرحباً! الأمور تمام، جاهز لمساعدتك في أي فعالية أو فكرة داخل المنصة.",
                "يسعد أوقاتك! هل نبحث عن فرص جديدة أم نجهز ملفك وفريقك؟",
            ]
        return random.choice(options)

    if fn:
        options = [
            f"Hey **{fn}**! ✨ Doing great and super excited to help out today — what are we tackling first?",
            f"Hi **{fn}**! 🌟 All good on my end! Tell me what's on your mind — events, teams, or updating your profile?",
            f"Great to hear from you, **{fn}**! 🚀 Ready whenever you are — want to explore opportunities or fine-tune your profile?",
            f"Hey there, **{fn}**! 💡 Feeling energized and ready to brainstorm with you — what's the plan today?",
        ]
    else:
        options = [
            "Hey there! ✨ Doing great and ready to help — what are we looking into today?",
            "Hi! 🌟 All good here! Ask me about opportunities on [Explore](/app/explore), [Teams](/app/teams), or your CV!",
        ]
    return random.choice(options)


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
        intro = random.choice([
            f"شيكت لك على ملفك وبياناتك يا **{name}** في **EVENTIFY**:",
            f"بناءً على مهاراتك وبياناتك الحالية يا **{name}**، هي خلاصة ملفك:",
            f"على طول يا **{name}** ✨ هذه نظرة سريعة على ملفك في **EVENTIFY**:",
        ])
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
            random.choice([
                "✨ هذه أحدث الفرص المتاحة حالياً داخل منصة **EVENTIFY**:",
                "🚀 شيكت لك على الفعاليات المفتوحة الآن في **EVENTIFY** — هي أبرز الخيارات:",
                "💡 لقيت لك هذه الفرص الحية المتوفرة حالياً في **EVENTIFY**:",
            ])
            if ar
            else random.choice([
                "✨ Here are the active opportunities currently open on **EVENTIFY**:",
                "🚀 Checked live listings for you — here's what's open on **EVENTIFY**:",
            ])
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

    if re.search(r"(?:منظم|شرك|جامع|وثق|توثيق|شهاد|org|verif|certif)", q):
        if ar:
            return "\n\n".join([
                "🏢 **المنظمات والتوثيق والشهادات في EVENTIFY:**",
                "• تسجل الجهات والمنظمات عبر **[إنشاء حساب](/auth/signup)** وترفع وثائق الاعتماد ليراجعها فريق الإدارة قبل السماح بنشر الفعاليات.\n"
                "• بعد التوثيق تنشر المنظمة فرصها وتدير المتقدمين وتُصدر الشهادات للطلبة المشاركين.\n"
                "• لمتابعة جديد المنظمات المعتمدة تصفح **[المنشورات](/app/posts)**.",
            ])
        return "🏢 Organizations register via **[Sign Up](/auth/signup)** and undergo admin verification before publishing official events and issuing certificates."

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


def _format_identity_reply(language: str, student_context: Optional[dict], gender: Optional[str] = None) -> str:
    ar = language == "ar"
    fn = _first_name(student_context)
    g = gender or _infer_user_gender(student_context)
    is_fem = g == "female"
    if ar:
        if fn:
            hello = random.choice([
                f"أهلاً **{fn}**! ✨",
                f"مرحباً **{fn}**! 🌟",
                f"{'حياكِ' if is_fem else 'حياك'} الله **{fn}**! 🚀",
            ])
        else:
            hello = "أهلاً بكِ! ✨" if is_fem else "أهلاً بك! ✨"
        if is_fem:
            return "\n\n".join([
                f"{hello} أنا **رفيق**، المساعد الذكي المخصّص لمنصة **EVENTIFY** (إيفينتيفاي).",
                "💡 **كيف أساعدكِ داخل المنصة؟**\n"
                "1. 🏆 **استكشاف الفرص:** أرشّح لكِ المسابقات، ورش العمل، والدورات المتاحة في [استكشف الفرص](/app/explore).\n"
                "2. 📄 **تقييم السيرة الذاتية:** أحلّل مهاراتكِ وملف الـ CV وأقترح عليكِ أنسب الفرص عبر [رفع السيرة الذاتية](/app/upload-cv).\n"
                "3. 👥 **الفرق والمنظمات:** أساعدكِ في إيجاد فرق مفتوحة في [صفحة الفرق](/app/teams) ومتابعة [المنشورات](/app/posts).\n"
                "4. 🧠 **المجالات التقنية والهندسية:** أجيبكِ عن أي سؤال في البرمجة، الذكاء الاصطناعي، الأمن السيبراني، أو التخصصات الهندسية.",
                "💬 هل تودين البدء باستعراض الفعاليات المتاحة أم بتحليل مهاراتكِ؟",
            ])
        return "\n\n".join([
            f"{hello} أنا **رفيق**، المساعد الذكي المخصّص لمنصة **EVENTIFY** (إيفينتيفاي).",
            "💡 **كيف أساعدك داخل المنصة؟**\n"
            "1. 🏆 **استكشاف الفرص:** أرشّح لك المسابقات، ورش العمل، والدورات المتاحة في [استكشف الفرص](/app/explore).\n"
            "2. 📄 **تقييم السيرة الذاتية:** أحلّل مهاراتك وملف الـ CV وأقترح عليك أنسب الفرص عبر [رفع السيرة الذاتية](/app/upload-cv).\n"
            "3. 👥 **الفرق والمنظمات:** أساعدك في إيجاد فرق مفتوحة في [صفحة الفرق](/app/teams) ومتابعة [المنشورات](/app/posts).\n"
            "4. 🧠 **المجالات التقنية والهندسية:** أجيبك عن أي سؤال في البرمجة، الذكاء الاصطناعي، الأمن السيبراني، أو التخصصات الهندسية.",
            "💬 هل تود البدء باستعراض الفعاليات المتاحة أم بتحليل مهاراتك؟",
        ])
    hello = f"Hey **{fn}**! ✨" if fn else "Hey there! ✨"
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
    last_break = max(clean.rfind("\n"), clean.rfind("."), clean.rfind("؟"), clean.rfind("!"))
    if last_break > len(clean) * 0.45:
        candidate = clean[: last_break + 1].strip()
        candidate = re.sub(r"\n?\s*\d+\.\s*$", "", candidate).strip()
        if candidate:
            return candidate
    return clean


def _build_grounded_fallback(
    language: str,
    chunks: list[dict],
    warning: Optional[str] = None,
    message: str = "",
) -> str:
    ar = language == "ar"
    top = chunks[0] if chunks else None
    if top and message.strip():
        q_tokens = set(expand_query_tokens(message))
        doc_tokens = set(tokenize(f"{top.get('title', '')} {top.get('text', '')}"))
        if q_tokens and not (q_tokens & doc_tokens):
            top = None

    if not top:
        warn_low = str(warning or "").lower()
        no_provider = not warning or "no active ai provider" in warn_low
        if ar:
            if no_provider:
                return "✨ أشتغل حالياً بالوضع المحلي لعدم توفر مفتاح مزوّد AI فعلي بعد — بس معك بكل خطوة! اسألني عن [استكشاف الفرص](/app/explore) أو [الفرق](/app/teams) أو تحليل سيرتك الذاتية."
            if "429" in warn_low or "quota" in warn_low or "exhausted" in warn_low or "rate" in warn_low:
                return "✨ مزوّد الذكاء الاصطناعي مضغوط لحظياً الآن (Rate Limit). ثوانٍ وجرّب مرة ثانية، أو اسألني مباشرة عن [استكشاف الفرص](/app/explore) أو [الفرق](/app/teams) وأجاوبك فوراً من بيانات المنصة!"
            return "✨ صار بطء أو انقطاع مؤقت بالاتصال بمزوّد الذكاء الاصطناعي، فجاوبتك من بيانات المنصة المحلية. جرب تسأل عن [استكشاف الفرص](/app/explore) أو [الفرق](/app/teams) أو أعد الإرسال بعد لحظة!"
        if no_provider:
            return "Hi! ✨ Rafeeq is running in local fallback mode because no active AI provider key is configured yet. Ask me about [Explore](/app/explore), [Teams](/app/teams), or CV readiness!"
        return "Hi! ✨ The AI provider is temporarily busy or timed out. Please retry in a few seconds, or ask directly about [Explore](/app/explore) or [Teams](/app/teams)!"

    snippet = select_language_text(top["text"], ar)
    if len(snippet) > 650:
        snippet = f"{snippet[:650].rsplit(' ', 1)[0]}..."
    if ar:
        return snippet
    return f"Based on **{top['title']}**:\n\n{snippet}"
