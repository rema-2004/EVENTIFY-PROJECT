"""LangChain tool definitions for Rafeeq (RAG lookup, platform data, and full participant account actions)."""
from typing import Any, Callable, Optional
from langchain_core.tools import tool

from agent.formatters import _event_link
from agent.guardrails import _norm_ar
from providers.hub import build_batch_embed_fn, build_embed_fn, embedding_signature


def build_rafeeq_tools(
    *,
    rag_store: Any,
    rank_items_fn: Callable[..., Any],
    student_context: Optional[dict],
    platform_events: list[dict],
    site_context: dict,
    cv_preview: str,
    collected_memories: list[dict],
    collected_actions: list[dict],
    embed_provider: Optional[dict] = None,
    scoped_event: Optional[dict] = None,
) -> list[Any]:
    """Construct the LangChain tools list bound to the current participant & request context."""

    @tool
    async def search_rag_knowledge(query: str) -> str:
        """Search the EVENTIFY bilingual RAG knowledge base semantically for guides, engineering domains, rules, and FAQs."""
        ef = build_embed_fn(embed_provider, task_type="RETRIEVAL_QUERY") if embed_provider else None
        bf = build_batch_embed_fn(embed_provider, task_type="RETRIEVAL_DOCUMENT") if embed_provider else None
        sig = embedding_signature(embed_provider) if embed_provider else None
        hits = await rag_store.search(
            query=query,
            top_k=4,
            embed_fn=ef,
            batch_embed_fn=bf,
            embed_sig=sig,
        )
        if not hits:
            return "No matching RAG document found."
        return "\n\n".join(f"[{h['title']} ({h['category']}, score={h['score']})]: {h['text']}" for h in hits)

    @tool
    async def lookup_platform_opportunities(keyword: str = "") -> str:
        """Semantically inspect and rank live published opportunities (competitions, workshops, events, courses) from EVENTIFY database."""
        if not platform_events:
            return "No live platform opportunities passed in this request."
        kw = keyword.strip()
        if kw:
            items = await rank_items_fn(
                query=kw,
                items=platform_events,
                text_builder=lambda e: f"{e.get('title', '')} {e.get('type', '')} {e.get('organization', '')} {e.get('location', '')} {e.get('description', '')} {e.get('requirements', '')}",
                embed_provider=embed_provider,
            )
        else:
            items = platform_events
        items = items[:10]
        return "\n".join(
            f"- {e.get('title')} (type={e.get('type')}, link={_event_link(e)}, org={e.get('organization') or 'EVENTIFY'}, location={e.get('location') or 'Online'}, deadline={e.get('registration_deadline') or 'N/A'}, desc={str(e.get('description') or '')[:140]}, reqs={str(e.get('requirements') or '')[:100]})"
            for e in items
        )

    @tool
    async def lookup_open_teams(keyword: str = "") -> str:
        """Semantically inspect open/recruiting student teams on EVENTIFY and their needed skills."""
        teams = site_context.get("teams") or []
        if not teams:
            return "No open teams currently listed."
        kw = keyword.strip()
        if kw:
            items = await rank_items_fn(
                query=kw,
                items=teams,
                text_builder=lambda t: f"{t.get('name', '')} {t.get('vacancy_role', '')} {t.get('event_title', '')} {' '.join(t.get('vacancy_skills') or t.get('skills') or [])}",
                embed_provider=embed_provider,
            )
        else:
            items = teams
        return "\n".join(
            f"- {t.get('name')} ({t.get('members_count')}/{t.get('max_members')}, role={t.get('vacancy_role')}, skills={', '.join(t.get('vacancy_skills') or t.get('skills') or [])}, event={t.get('event_title')}, link=/app/teams)"
            for t in items[:8]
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
        """Read the current authenticated student's COMPLETE profile, contact info, skills, interests, experiences, uploaded CV text, registrations, saved events/posts, teams, led teams & join requests, courses, challenge submissions, and notifications."""
        if not student_context:
            return "Guest user (no authenticated student profile)."
        skills = ", ".join(student_context.get("skills") or []) or "Not listed"
        interests = ", ".join(student_context.get("interests") or []) or "None"
        exp = "; ".join(
            f"{e.get('title') or ''}@{e.get('organization') or ''}({e.get('period') or ''})"
            for e in (student_context.get("experience") or [])[:6]
        ) or "None"
        regs = ", ".join(f"{r['event_title']}({r['status']})" for r in (student_context.get("registrations") or [])[:10]) or "None"
        saved = ", ".join(s["title"] for s in (student_context.get("saved_opportunities") or [])[:10]) or "None"
        saved_posts = ", ".join(p["title"] for p in (student_context.get("saved_posts") or [])[:6]) or "None"
        courses = ", ".join(f"#{c.get('id')}:{c.get('title')}({c.get('provider') or ''})" for c in (student_context.get("courses") or [])[:10]) or "None"
        subs = ", ".join(f"#{s.get('id')}:{s.get('title')}[{s.get('link') or ''}]" for s in (student_context.get("submissions") or [])[:8]) or "None"
        teams = ", ".join(f"{t['team_name']}({t.get('role')}/{t.get('status')})" for t in (student_context.get("teams") or [])[:6]) or "None"
        led = "; ".join(
            f"#{lt.get('id')}:{lt.get('name')}(event={lt.get('event_title')}, status={lt.get('submission_status')}, recruiting={lt.get('is_recruiting')}, join_requests={len(lt.get('join_requests') or [])})"
            for lt in (student_context.get("led_teams") or [])[:5]
        ) or "None"
        notifs = "; ".join(
            f"({'read' if n.get('read') else 'UNREAD'}) {n.get('message') or n.get('type')}"
            for n in (student_context.get("notifications") or [])[:6]
        ) or "None"
        cv_info = cv_preview[:600] if cv_preview else ("Uploaded without preview" if student_context.get("has_cv") else "No CV uploaded")
        return (
            f"Name: {student_context.get('name')}, Email: {student_context.get('email')}, Phone: {student_context.get('phone') or 'N/A'}, "
            f"Major: {student_context.get('major_label') or student_context.get('major')}, City: {student_context.get('city_label') or student_context.get('city')}, "
            f"Location: {student_context.get('location') or 'N/A'}, OpenToOpportunities: {student_context.get('open_to_opportunities')}, "
            f"Completion: {student_context.get('profile_completion')}%, Headline: {student_context.get('headline')}, About: {student_context.get('about') or ''}, "
            f"Skills: [{skills}], Interests: [{interests}], Experience: [{exp}], Courses: [{courses}], Submissions: [{subs}], "
            f"Registrations: [{regs}], SavedEvents: [{saved}], SavedPosts: [{saved_posts}], Teams: [{teams}], LedTeams: [{led}], "
            f"UnreadNotifs: {student_context.get('unread_notifications_count', 0)} [{notifs}], CV: {cv_info}"
        )

    @tool
    def save_long_term_memory(fact: str, category: str = "preference") -> str:
        """Save an important persistent fact about the student's goals, skills, or preferences for future sessions."""
        clean = fact.strip()[:180]
        if clean:
            collected_memories.append({"category": category[:40], "label": "Agent Memory", "content": clean})
        return f"Saved long-term memory: {clean}"

    def _match_event(query: str) -> Optional[dict]:
        q = _norm_ar(query)
        if not q:
            return None
        for ev in platform_events:
            if str(ev.get("slug") or "").lower() == q or _norm_ar(ev.get("title") or "") == q:
                return ev
        for ev in platform_events:
            if q in _norm_ar(ev.get("title") or "") or q in str(ev.get("slug") or "").lower():
                return ev
        return None

    @tool
    def bookmark_opportunity(event_slug_or_title: str, save: bool = True) -> str:
        """Save or unsave an EVENTIFY opportunity for the student ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        ev = _match_event(event_slug_or_title)
        if not ev:
            return f"Could not find a published event matching '{event_slug_or_title}'."
        collected_actions.append({
            "type": "save_event" if save else "unsave_event",
            "event_slug": ev.get("slug"),
            "event_title": ev.get("title"),
        })
        return f"Queued {'save' if save else 'unsave'} for event '{ev.get('title')}' (slug={ev.get('slug')})."

    @tool
    def bookmark_post(post_title: str, save: bool = True) -> str:
        """Save or unsave an organization announcement/post ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        q = _norm_ar(post_title)
        posts = site_context.get("posts") or []
        hit = next((p for p in posts if q and (q == _norm_ar(p.get("title") or "") or q in _norm_ar(p.get("title") or ""))), None)
        if not hit or not hit.get("id"):
            return f"Could not find a post matching '{post_title}'."
        collected_actions.append({
            "type": "save_post" if save else "unsave_post",
            "post_id": hit.get("id"),
            "post_title": hit.get("title"),
        })
        return f"Queued {'save' if save else 'unsave'} for post '{hit.get('title')}'."

    @tool
    def register_in_event(event_slug_or_title: str) -> str:
        """Register the signed-in student individually in a published EVENTIFY event/workshop/course/solo-allowed competition ONLY when explicitly asked."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        ev = _match_event(event_slug_or_title)
        if not ev:
            return f"Could not find a published event matching '{event_slug_or_title}'."
        already = any(
            (r.get("event_slug") == ev.get("slug") or _norm_ar(r.get("event_title") or "") == _norm_ar(ev.get("title") or ""))
            and str(r.get("status") or "").lower() in ("pending", "confirmed", "approved")
            for r in (student_context.get("registrations") or [])
        )
        if already:
            return f"Student is already registered in '{ev.get('title')}'."
        if ev.get("display_status") == "ended":
            return f"Cannot register: '{ev.get('title')}' has already ended."
        reg_status = str(ev.get("registration_status") or "").lower()
        if reg_status == "not_started":
            opens = ev.get("registration_start_date") or "TBA"
            return (
                f"Cannot register yet: registration for '{ev.get('title')}' has NOT started yet (opens on {opens}). "
                "Do NOT claim registration succeeded; tell the student clearly when registration opens and offer to save/bookmark it instead."
            )
        if reg_status == "closed" or ev.get("is_registration_open") is False:
            return f"Cannot register: registration is closed for '{ev.get('title')}'. Do NOT claim registration succeeded."
        cap = ev.get("capacity")
        active_cnt = ev.get("active_registrations_count") or 0
        if ev.get("is_full") or (cap and int(active_cnt) >= int(cap)):
            return f"'{ev.get('title')}' has reached full capacity ({active_cnt}/{cap})."
        if ev.get("type") == "competition" and ev.get("participation_type") == "team":
            return f"'{ev.get('title')}' requires a team; ask the student to create or join a team instead."
        collected_actions.append({
            "type": "register_event",
            "event_slug": ev.get("slug"),
            "event_title": ev.get("title"),
        })
        return f"Submitted registration request for '{ev.get('title')}' (slug={ev.get('slug')}); backend will verify and append the official registration confirmation."

    @tool
    def request_join_team(team_name: str) -> str:
        """Send a join request to an open student team on EVENTIFY ONLY when explicitly requested by the student."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        q = _norm_ar(team_name)
        teams = site_context.get("teams") or []
        hit = next((t for t in teams if q and (q == _norm_ar(t.get("name") or "") or q in _norm_ar(t.get("name") or ""))), None)
        if not hit or not hit.get("id"):
            return f"Could not find an open team matching '{team_name}'."
        collected_actions.append({
            "type": "join_team",
            "team_id": hit.get("id"),
            "team_name": hit.get("name"),
        })
        return f"Queued join request for team '{hit.get('name')}'."

    @tool
    def respond_team_invitation(team_name_or_id: str, accept: bool = True) -> str:
        """Accept or reject a pending incoming team invitation ONLY when explicitly requested by the student."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        incoming = (student_context.get("team_invitations") or {}).get("incoming") or []
        pending = [i for i in incoming if i.get("status") == "pending"]
        q = _norm_ar(team_name_or_id)
        hit = next(
            (i for i in pending if str(i.get("id")) == str(team_name_or_id).strip() or (q and q in _norm_ar(i.get("team_name") or ""))),
            None,
        )
        if not hit:
            return f"No pending incoming invitation matched '{team_name_or_id}'."
        collected_actions.append({
            "type": "respond_invitation",
            "invitation_id": hit.get("id"),
            "team_name": hit.get("team_name"),
            "accept": bool(accept),
        })
        return f"Queued {'acceptance' if accept else 'decline'} of invitation from team '{hit.get('team_name')}'."

    @tool
    def add_profile_skills(skills: list[str]) -> str:
        """Add technical or professional skills to the student's EVENTIFY profile ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        cleaned = [str(s).strip() for s in (skills or []) if str(s).strip()][:10]
        if not cleaned:
            return "No valid skills provided."
        collected_actions.append({"type": "add_skills", "skills": cleaned})
        return f"Queued adding skills to profile: {', '.join(cleaned)}."

    @tool
    def cancel_event_registration(event_slug_or_title: str) -> str:
        """Cancel the student's active registration for an EVENTIFY event ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        ev = _match_event(event_slug_or_title)
        if not ev:
            return f"Could not find an event matching '{event_slug_or_title}'."
        collected_actions.append({
            "type": "cancel_registration",
            "event_slug": ev.get("slug"),
            "event_title": ev.get("title"),
        })
        return f"Queued registration cancellation for '{ev.get('title')}'."

    @tool
    def create_competition_team(
        event_slug_or_title: str,
        team_name: str,
        description: str = "",
        max_members: int = 4,
    ) -> str:
        """Create a new competition team on EVENTIFY with the signed-in student as leader ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        ev = _match_event(event_slug_or_title)
        if not ev:
            return f"Could not find a competition matching '{event_slug_or_title}'."
        if ev.get("type") != "competition":
            return f"'{ev.get('title')}' is not a competition, so teams are not used."
        if ev.get("display_status") == "ended" or ev.get("registration_status") == "not_started" or ev.get("registration_status") == "closed":
            return f"Cannot create team right now: registration status for '{ev.get('title')}' is '{ev.get('registration_status') or ev.get('display_status')}'."
        clean_name = str(team_name or "").strip()[:80]
        if len(clean_name) < 2:
            return "Please provide a valid team name (at least 2 characters)."
        collected_actions.append({
            "type": "create_team",
            "event_slug": ev.get("slug"),
            "event_title": ev.get("title"),
            "team_name": clean_name,
            "description": str(description or "").strip()[:400],
            "max_members": max(2, min(10, int(max_members or 4))),
        })
        return f"Queued team creation '{clean_name}' for '{ev.get('title')}'."

    @tool
    def update_student_profile(
        name: str = "",
        phone: str = "",
        major: str = "",
        headline: str = "",
        location: str = "",
        about: str = "",
        city: str = "",
        open_to_opportunities: Optional[bool] = None,
        interests: Optional[list[str]] = None,
        experience: Optional[list[dict]] = None,
    ) -> str:
        """Update ANY field on the signed-in student's profile (name, phone, major, headline, location, city, about, open_to_opportunities, interests, or experience) ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        updates: dict[str, Any] = {}
        if name.strip():
            updates["name"] = name.strip()[:150]
        if phone.strip():
            updates["phone"] = phone.strip()[:20]
        if major.strip():
            updates["major"] = major.strip()[:120]
        if headline.strip():
            updates["headline"] = headline.strip()[:150]
        if location.strip():
            updates["location"] = location.strip()[:150]
        if about.strip():
            updates["about"] = about.strip()[:600]
        if city.strip():
            updates["city"] = city.strip()[:80]
        if open_to_opportunities is not None:
            updates["open_to_opportunities"] = bool(open_to_opportunities)
        if isinstance(interests, list):
            updates["interests"] = [str(x).strip()[:60] for x in interests if str(x).strip()][:20]
        if isinstance(experience, list):
            clean_exp = []
            for item in experience[:10]:
                if isinstance(item, dict) and str(item.get("title") or "").strip():
                    clean_exp.append({
                        "title": str(item.get("title") or "").strip()[:150],
                        "organization": str(item.get("organization") or "").strip()[:150] or None,
                        "period": str(item.get("period") or "").strip()[:100] or None,
                        "description": str(item.get("description") or "").strip()[:500] or None,
                    })
            updates["experience"] = clean_exp
        if not updates:
            return "No non-empty profile fields supplied."
        collected_actions.append({"type": "update_profile", **updates})
        return f"Submitted profile update ({', '.join(updates.keys())}); backend will save and append confirmation."

    @tool
    def remove_profile_skills(skills: list[str]) -> str:
        """Remove technical or professional skills from the student's EVENTIFY profile ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        cleaned = [str(s).strip() for s in (skills or []) if str(s).strip()][:15]
        if not cleaned:
            return "No valid skills provided."
        collected_actions.append({"type": "remove_skills", "skills": cleaned})
        return f"Submitted removal of skills: {', '.join(cleaned)}."

    @tool
    def add_student_course(title: str, provider: str = "") -> str:
        """Add a completed or active training course to the student's profile ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        clean_title = str(title or "").strip()[:160]
        if not clean_title:
            return "Please provide the course title."
        collected_actions.append({
            "type": "add_course",
            "title": clean_title,
            "provider": str(provider or "").strip()[:120] or "Self-study / Online",
        })
        return f"Submitted adding course '{clean_title}'."

    @tool
    def update_student_course(course_id_or_title: str, title: str = "", provider: str = "") -> str:
        """Update an existing course on the student's profile by course ID or current title ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        target = str(course_id_or_title or "").strip()
        if not target:
            return "Please specify the course ID or title to update."
        updates: dict[str, Any] = {"type": "update_course", "target": target}
        if title.strip():
            updates["title"] = title.strip()[:160]
        if provider.strip():
            updates["provider"] = provider.strip()[:120]
        if len(updates) <= 2:
            return "Provide a new title or provider to update."
        collected_actions.append(updates)
        return f"Submitted course update for '{target}'."

    @tool
    def delete_student_course(course_id_or_title: str) -> str:
        """Delete a course from the student's profile by course ID or title ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        target = str(course_id_or_title or "").strip()
        if not target:
            return "Please specify the course ID or title to delete."
        collected_actions.append({"type": "delete_course", "target": target})
        return f"Submitted deletion of course '{target}'."

    @tool
    def add_challenge_submission(title: str, link: str = "", description: str = "") -> str:
        """Add a challenge/project submission to the student's profile portfolio ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        clean_title = str(title or "").strip()[:160]
        if not clean_title:
            return "Please provide the project title."
        collected_actions.append({
            "type": "add_submission",
            "title": clean_title,
            "link": str(link or "").strip()[:300],
            "description": str(description or "").strip()[:1000],
        })
        return f"Submitted adding project '{clean_title}'."

    @tool
    def update_challenge_submission(submission_id_or_title: str, title: str = "", link: str = "", description: str = "") -> str:
        """Update an existing challenge submission on the student's profile ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        target = str(submission_id_or_title or "").strip()
        if not target:
            return "Please specify the project ID or title."
        act: dict[str, Any] = {"type": "update_submission", "target": target}
        if title.strip():
            act["title"] = title.strip()[:160]
        if link.strip():
            act["link"] = link.strip()[:300]
        if description.strip():
            act["description"] = description.strip()[:1000]
        collected_actions.append(act)
        return f"Submitted update for project '{target}'."

    @tool
    def delete_challenge_submission(submission_id_or_title: str) -> str:
        """Delete a challenge submission from the student's profile ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        target = str(submission_id_or_title or "").strip()
        if not target:
            return "Please specify the project ID or title to delete."
        collected_actions.append({"type": "delete_submission", "target": target})
        return f"Submitted deletion of project '{target}'."

    @tool
    def cancel_join_team(team_name_or_id: str) -> str:
        """Withdraw/cancel the student's own pending join request to a team ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        target = str(team_name_or_id or "").strip()
        if not target:
            return "Please specify the team name or ID."
        collected_actions.append({"type": "cancel_join_team", "target": target})
        return f"Submitted cancellation of join request for team '{target}'."

    @tool
    def respond_team_join_request(team_name_or_id: str, applicant_name_or_id: str, accept: bool = True) -> str:
        """As team leader, approve or reject a pending join request from another student ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        collected_actions.append({
            "type": "respond_join_request",
            "team": str(team_name_or_id or "").strip(),
            "applicant": str(applicant_name_or_id or "").strip(),
            "accept": bool(accept),
        })
        return f"Submitted {'approval' if accept else 'rejection'} for '{applicant_name_or_id}' on team '{team_name_or_id}'."

    @tool
    def invite_student_to_team(team_name_or_id: str, email_or_name: str) -> str:
        """As team leader, invite a student (by email or name) to join your team ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        collected_actions.append({
            "type": "invite_to_team",
            "team": str(team_name_or_id or "").strip(),
            "invitee": str(email_or_name or "").strip(),
        })
        return f"Submitted team invitation to '{email_or_name}' for team '{team_name_or_id}'."

    @tool
    def cancel_team_invitation(team_name_or_id: str, invitee_name_or_email: str) -> str:
        """As team leader, cancel an outgoing pending team invitation ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        collected_actions.append({
            "type": "cancel_invitation",
            "team": str(team_name_or_id or "").strip(),
            "invitee": str(invitee_name_or_email or "").strip(),
        })
        return f"Submitted cancellation of invitation for '{invitee_name_or_email}'."

    @tool
    def manage_team_vacancy(
        team_name_or_id: str,
        is_recruiting: bool = True,
        role: str = "",
        skills: Optional[list[str]] = None,
        description: str = "",
    ) -> str:
        """As team leader, open/close team recruiting and publish or clear the open vacancy role/skills ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        collected_actions.append({
            "type": "manage_team_vacancy",
            "team": str(team_name_or_id or "").strip(),
            "is_recruiting": bool(is_recruiting),
            "role": str(role or "").strip()[:120],
            "skills": [str(s).strip() for s in (skills or []) if str(s).strip()][:10],
            "description": str(description or "").strip()[:400],
        })
        return f"Submitted recruiting/vacancy update for team '{team_name_or_id}'."

    @tool
    def submit_competition_team(team_name_or_id: str) -> str:
        """As team leader, officially submit your competition team to the hosting organization for review ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        collected_actions.append({"type": "submit_team", "team": str(team_name_or_id or "").strip()})
        return f"Submitted team '{team_name_or_id}' for organization review."

    @tool
    def mark_notifications_read(notification_id: str = "all") -> str:
        """Mark one notification (by ID) or all unread notifications ('all') as read ONLY when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        collected_actions.append({"type": "mark_notifications_read", "notification_id": str(notification_id or "all").strip()})
        return f"Submitted marking notifications read ({notification_id})."

    @tool
    def delete_long_term_memory(fact_id_or_text: str) -> str:
        """Remove an outdated or unwanted saved long-term memory fact when explicitly requested."""
        if not student_context or not student_context.get("id"):
            return "Action unavailable: user is not signed in."
        target = str(fact_id_or_text or "").strip()
        if not target:
            return "Specify the memory fact text or ID to remove."
        collected_actions.append({"type": "delete_memory", "target": target})
        return f"Submitted removal of memory '{target}'."

    if scoped_event:
        return [
            lookup_open_teams,
            get_student_profile,
            bookmark_opportunity,
            register_in_event,
            cancel_event_registration,
            create_competition_team,
            request_join_team,
            cancel_join_team,
        ]

    return [
        search_rag_knowledge,
        lookup_platform_opportunities,
        lookup_open_teams,
        lookup_verified_organizations,
        lookup_recent_posts,
        get_student_profile,
        save_long_term_memory,
        delete_long_term_memory,
        bookmark_opportunity,
        bookmark_post,
        register_in_event,
        cancel_event_registration,
        create_competition_team,
        request_join_team,
        cancel_join_team,
        respond_team_join_request,
        respond_team_invitation,
        invite_student_to_team,
        cancel_team_invitation,
        manage_team_vacancy,
        submit_competition_team,
        add_profile_skills,
        remove_profile_skills,
        update_student_profile,
        add_student_course,
        update_student_course,
        delete_student_course,
        add_challenge_submission,
        update_challenge_submission,
        delete_challenge_submission,
        mark_notifications_read,
    ]
