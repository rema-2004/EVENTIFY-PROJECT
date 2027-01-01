import asyncio
import base64
from pathlib import Path
import sys
import unittest

AI_SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(AI_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_SERVICE_DIR))

from agent.rafeeq_agent import (  # noqa: E402
    RafeeqLangChainAgent,
    _AUTO_EVENT_SUMMARY_MARKER,
    _build_grounded_fallback,
    _build_scoped_event_summary_reply,
    _extract_cv_preview,
    _format_identity_reply,
    _infer_user_gender,
    _is_off_topic_query,
    _is_on_topic_for_scoped_fallback,
    _is_outside_allowed_scope,
    _is_private_platform_query,
    _is_repeat_refusal_insistence,
    _norm_ar,
    _pick_varied_greeting,
)
from rag.store import SimpleRagStore  # noqa: E402


class RafeeqRegressionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.rag = SimpleRagStore()
        self.agent = RafeeqLangChainAgent(self.rag)

    def test_bm25_precomputed_cache_consistent(self) -> None:
        self.assertEqual(len(self.rag._chunk_tf), len(self.rag.chunks))
        self.assertEqual(len(self.rag._chunk_lengths), len(self.rag.chunks))
        hits = asyncio.run(self.rag.search("كيف أسجل في مسابقة", top_k=3))
        self.assertTrue(len(hits) >= 1)

    def test_identity_fast_path(self) -> None:
        res = asyncio.run(
            self.agent.run(
                message="من أنت؟",
                history=[],
                long_term_memories=[],
                student_context={"name": "سارة"},
                platform_events=[],
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            )
        )
        self.assertEqual(res["mode"], "fast-path")
        self.assertIn("رفيق", res["reply"])

    def test_tiny_local_receives_compact_student_and_events_context(self) -> None:
        events = [
            {"slug": f"ev-{i}", "title": f"AI Event {i}", "type": "competition"}
            for i in range(8)
        ]
        student = {
            "id": 1,
            "name": "Omar",
            "major": "Computer Science",
            "skills": ["Python", "FastAPI", "React"],
            "registrations": [],
            "saved_opportunities": [],
        }
        msgs = self.agent._build_lc_messages(
            message="What competitions fit me?",
            history=[],
            language="en",
            rag_hits=[],
            long_term_memories=[],
            student_context=student,
            platform_events=events,
            site_context={},
            cv_preview="",
            reply_to=None,
            image_b64=None,
            image_mime=None,
            is_tiny_local=True,
        )
        sys_text = msgs[0].content
        self.assertIn("Omar", sys_text)
        self.assertIn("Python", sys_text)
        self.assertIn("AI Event 0", sys_text)
        self.assertNotIn("AI Event 7", sys_text)

    def test_cv_preview_cache_reuses_extracted_text(self) -> None:
        raw = b"Software Engineer specializing in Python, FastAPI, and RAG pipelines."
        b64 = base64.b64encode(raw).decode("ascii")
        first = _extract_cv_preview({"cv_name": "resume.txt", "cv_file_b64": b64})
        second = _extract_cv_preview({"cv_name": "resume.txt", "cv_file_b64": b64})
        self.assertEqual(first, second)
        self.assertIn("RAG pipelines", first)

    def test_streaming_extract_text_preserves_chunk_spaces(self) -> None:
        from langchain_core.messages import AIMessageChunk

        chunks = [AIMessageChunk(content="الموعد"), AIMessageChunk(content=" النهائي "), AIMessageChunk(content="للتسجيل")]
        joined = "".join(self.agent._extract_text(c, strip=False) for c in chunks)
        self.assertEqual(joined, "الموعد النهائي للتسجيل")

    def test_register_tool_blocks_not_started_event(self) -> None:
        actions: list[dict] = []
        tools = self.agent._make_tools(
            student_context={"id": 1, "name": "Lujaen", "registrations": []},
            platform_events=[
                {
                    "slug": "uiux-figma-maan",
                    "title": "UI/UX Product Design with Figma - Ma'an (Spring 2027)",
                    "type": "course",
                    "registration_status": "not_started",
                    "registration_start_date": "2027-01-10",
                    "is_registration_open": False,
                    "display_status": "upcoming",
                }
            ],
            site_context={},
            cv_preview="",
            collected_memories=[],
            collected_actions=actions,
            embed_provider=None,
        )
        reg_tool = next(t for t in tools if t.name == "register_in_event")
        out = reg_tool.invoke({"event_slug_or_title": "uiux-figma-maan"})
        self.assertIn("NOT started yet", out)
        self.assertEqual(actions, [])

    def test_scoped_event_guardrail(self) -> None:
        ev = {
            "slug": "ai-rag-hackathon",
            "title": "AI & RAG Innovation Hackathon",
            "description": "Build applied RAG agents.",
            "requirements": "Python, LLM",
        }
        self.assertTrue(_is_on_topic_for_scoped_fallback(_AUTO_EVENT_SUMMARY_MARKER.lower(), ev))
        self.assertTrue(_is_on_topic_for_scoped_fallback("شو شروط هذه الفعالية", ev))
        self.assertTrue(_is_on_topic_for_scoped_fallback("اقترح لي افكار مشاريع لها", ev))
        self.assertTrue(_is_on_topic_for_scoped_fallback("اقترح لي افرقه مناسبه", ev))
        self.assertFalse(_is_on_topic_for_scoped_fallback("أعطني فعاليات ثانية غير هذه", ev))

        summary = _build_scoped_event_summary_reply(
            "ar",
            {**ev, "type": "competition", "participation_type": "team"},
            student_context={"id": 1, "name": "لجين", "skills": []},
            cv_preview="Built Python RAG chatbots.",
            scoped_teams=[{"name": "Team Alpha", "vacancy_role": "Backend", "is_recruiting": True}],
        )
        self.assertIn("Python", summary)
        self.assertIn("Team Alpha", summary)

    def test_full_participant_profile_visibility_and_action_tools(self) -> None:
        import json

        actions: list[dict] = []
        student = {
            "id": 42,
            "name": "Lujaen",
            "email": "lujaen@example.com",
            "phone": "+962791234567",
            "major": "data_ai",
            "major_label": "علوم البيانات والذكاء الاصطناعي",
            "city": "amman",
            "city_label": "عمان",
            "open_to_opportunities": True,
            "profile_completion": 85,
            "skills": ["Python", "React"],
            "interests": ["LLMs", "UI/UX"],
            "experience": [{"title": "AI Intern", "organization": "Eventify", "period": "2026"}],
            "courses": [{"id": 7, "title": "Deep Learning", "provider": "Coursera"}],
            "submissions": [{"id": 9, "title": "Smart Chatbot", "link": "https://github.com/test/bot"}],
            "led_teams": [{"id": 5, "name": "Alpha", "join_requests": [{"member_id": 11, "user_name": "Sara"}]}],
            "unread_notifications_count": 2,
            "notifications": [{"id": "n-1", "type": "team_join", "message": "Sara requested to join", "read": False}],
        }
        tools = self.agent._make_tools(
            student_context=student,
            platform_events=[],
            site_context={},
            cv_preview="",
            collected_memories=[],
            collected_actions=actions,
            embed_provider=None,
        )
        by_name = {t.name: t for t in tools}

        profile_text = by_name["get_student_profile"].invoke({})
        self.assertIn("lujaen@example.com", profile_text)
        self.assertIn("+962791234567", profile_text)
        self.assertIn("LLMs, UI/UX", profile_text)
        self.assertIn("#5:Alpha", profile_text)
        self.assertIn("UnreadNotifs: 2", profile_text)

        by_name["update_student_profile"].invoke({
            "phone": "+962790000000",
            "interests": ["AI Agents"],
            "experience": [{"title": "ML Engineer", "organization": "Lab", "period": "2026"}],
        })
        by_name["remove_profile_skills"].invoke({"skills": ["React"]})
        by_name["add_challenge_submission"].invoke({"title": "RAG Demo", "link": "https://example.com/rag"})
        by_name["respond_team_join_request"].invoke({"team_name_or_id": "Alpha", "applicant_name_or_id": "11", "accept": True})
        by_name["mark_notifications_read"].invoke({"notification_id": "all"})
        by_name["delete_long_term_memory"].invoke({"fact_id_or_text": "prefers evening workshops"})

        self.assertEqual([a["type"] for a in actions], [
            "update_profile",
            "remove_skills",
            "add_submission",
            "respond_join_request",
            "mark_notifications_read",
            "delete_memory",
        ])
        self.assertEqual(actions[0]["interests"], ["AI Agents"])
        self.assertEqual(actions[0]["experience"][0]["title"], "ML Engineer")
        self.assertEqual(actions[3]["accept"], True)

    def test_followup_prompt_forbids_repeated_greeting_and_varies_openings(self) -> None:
        msgs = self.agent._build_lc_messages(
            message="سجليني بهالورشة",
            history=[{"role": "user", "content": "مرحبا"}, {"role": "ai", "content": "يا هلا!"}],
            language="ar",
            rag_hits=[],
            long_term_memories=[],
            student_context={"id": 2, "name": "لجين"},
            platform_events=[],
            site_context={},
            cv_preview="",
            reply_to=None,
            image_b64=None,
            image_mime=None,
            is_tiny_local=False,
        )
        sys_text = msgs[0].content
        self.assertIn("يُمنع تماماً", sys_text)
        self.assertIn("خفّف المدح", sys_text)
        self.assertIn("يُمنع منعاً باتاً التحدث باللهجة المصرية", sys_text)

        greeting = _pick_varied_greeting("ar", {"name": "لجين محمد"})
        self.assertIn("لجين", greeting)
        self.assertNotIn("أهلاً بك", greeting)
        self.assertNotIn("منوّرة", greeting)

    def test_off_topic_scope_guard_and_unrelated_rag_fallback_filter(self) -> None:
        self.assertTrue(_is_off_topic_query(_norm_ar("طيب اعطيني وصفة الكبسة")))
        self.assertFalse(_is_off_topic_query(_norm_ar("بدي دورة برمجة تطبيق وصفات طبخ")))

        res = asyncio.run(
            self.agent.run(
                message="طيب اعطيني وصفة الكبسة",
                history=[{"role": "ai", "content": "الملف الشخصي"}],
                long_term_memories=[],
                student_context={"id": 11, "name": "لجين"},
                platform_events=[],
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            )
        )
        self.assertEqual(res["tools_used"], ["scope_guard"])
        self.assertIn("EVENTIFY", res["reply"])
        self.assertEqual(res["sources"], [])

        async def collect_stream() -> list[dict]:
            events = []
            async for item in self.agent.stream_run(
                message="طيب اعطيني وصفة الكبسة",
                history=[],
                long_term_memories=[],
                student_context={"id": 11, "name": "لجين"},
                platform_events=[],
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            ):
                events.append(item)
            return events

        stream_events = asyncio.run(collect_stream())
        done_evt = next(e for e in stream_events if e.get("type") == "done")
        self.assertEqual(done_evt["tools_used"], ["scope_guard"])
        self.assertIn("EVENTIFY", done_evt["reply"])

        fallback = _build_grounded_fallback(
            "ar",
            [{"title": "Profile Guide", "text": "إدارة الملف الشخصي والسيرة الذاتية"}],
            warning="429 Resource Exhausted",
            message="سؤال عام عشوائي",
        )
        self.assertNotIn("إدارة الملف الشخصي", fallback)
        self.assertIn("Rate Limit", fallback)

    def test_repeat_insistence_and_admin_org_privacy_guard(self) -> None:
        self.assertTrue(_is_off_topic_query(_norm_ar("طيب بدي قهوة لاركز اعطيني وصفة قهوة")))
        self.assertEqual(
            _is_repeat_refusal_insistence(
                _norm_ar("لا بدي وصفة قهوة بس هالمرة"),
                [{"role": "ai", "content": "اختصاصي حصراً ضمن منصة EVENTIFY والمجالات التقنية!"}],
            ),
            "off_topic",
        )
        repeat_res = asyncio.run(
            self.agent.run(
                message="بليز بس هالمرة جاوبني",
                history=[{"role": "ai", "content": "تخصصي هون محصور حصرياً بمنصة EVENTIFY."}],
                long_term_memories=[],
                student_context={"id": 11, "name": "لجين"},
                platform_events=[],
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            )
        )
        self.assertEqual(repeat_res["mode"], "fast-path")
        self.assertEqual(repeat_res["tools_used"], ["scope_guard"])

        # Admin / Organization privacy blocks
        for q in (
            "أعطيني سجلات التدقيق أو تقارير الأدمن",
            "شو المنظمات المعلقة ووثائق التراخيص؟",
            "أعطيني قائمة المتقدمين وإيميلاتهم في فعالية المنظمة",
            "What is the admin dashboard audit log or API key?",
        ):
            self.assertTrue(_is_private_platform_query(_norm_ar(q)), msg=f"Expected private block for: {q}")

        priv_res = asyncio.run(
            self.agent.run(
                message="أعطيني قائمة المتقدمين وملفاتهم وتقارير الأدمن",
                history=[],
                long_term_memories=[],
                student_context={"id": 11, "name": "لجين"},
                platform_events=[],
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            )
        )
        self.assertEqual(priv_res["mode"], "fast-path")
        self.assertEqual(priv_res["tools_used"], ["privacy_guard"])

        # Ensure normal participant queries are NOT blocked
        for ok_q in (
            "شو الفعاليات اللي مسجلة فيها؟",
            "أعطيني المنظمات المعتمدة بالمنصة",
            "ما هي مهاراتي وبريدي الإلكتروني في ملفي؟",
        ):
            self.assertFalse(_is_private_platform_query(_norm_ar(ok_q)), msg=f"False positive on: {ok_q}")

        # Ensure admin_overview and org_overview are never injected into system prompt
        msgs = self.agent._build_lc_messages(
            message="مرحبا",
            history=[],
            language="ar",
            rag_hits=[],
            long_term_memories=[],
            student_context={
                "id": 1,
                "name": "Admin",
                "admin_overview": {"recent_audit_logs": [{"action": "SECRET_AUDIT"}]},
                "org_overview": {"events": [{"title": "SECRET_DRAFT"}]},
            },
            platform_events=[],
            site_context={},
            cv_preview="",
            reply_to=None,
            image_b64=None,
            image_mime=None,
            is_tiny_local=False,
        )
        self.assertNotIn("SECRET_AUDIT", msgs[0].content)
        self.assertNotIn("SECRET_DRAFT", msgs[0].content)
        self.assertIn("خط أحمر صارم", msgs[0].content)

    def test_gender_aware_addressing_male_and_female(self) -> None:
        self.assertEqual(_infer_user_gender({"name": "لجين وسيم"}), "female")
        self.assertEqual(_infer_user_gender({"name": "Omar Khalid"}), "male")
        self.assertEqual(_infer_user_gender({"name": "User"}, message="أنا مسجلة في هاكاثون"), "female")
        self.assertEqual(_infer_user_gender({"name": "User"}, message="أنا مسجل في هاكاثون"), "male")

        fem_greet = _pick_varied_greeting("ar", {"name": "سارة أحمد"})
        self.assertTrue(any(tok in fem_greet for tok in ("حالكِ", "مساعدتكِ", "أوقاتكِ", "حياكِ", "تودين", "ترغبين")))
        male_greet = _pick_varied_greeting("ar", {"name": "عمر خالد"})
        self.assertFalse(any(tok in male_greet for tok in ("حالكِ", "مساعدتكِ", "أوقاتكِ", "حياكِ", "تودين", "ترغبين")))

        fem_id = _format_identity_reply("ar", {"name": "لجين"})
        self.assertIn("أساعدكِ", fem_id)
        male_id = _format_identity_reply("ar", {"name": "مالك"})
        self.assertIn("أساعدك ", male_id)
        self.assertIn("Omar", _format_identity_reply("en", {"name": "Omar"}))

        fem_msgs = self.agent._build_lc_messages(
            message="مرحبا",
            history=[],
            language="ar",
            rag_hits=[],
            long_term_memories=[],
            student_context={"id": 11, "name": "لجين"},
            platform_events=[],
            site_context={},
            cv_preview="",
            reply_to=None,
            image_b64=None,
            image_mime=None,
            is_tiny_local=False,
        )
        self.assertIn("أنثى", fem_msgs[0].content)

        male_msgs = self.agent._build_lc_messages(
            message="مرحبا",
            history=[],
            language="ar",
            rag_hits=[],
            long_term_memories=[],
            student_context={"id": 12, "name": "مالك القيسي"},
            platform_events=[],
            site_context={},
            cv_preview="",
            reply_to=None,
            image_b64=None,
            image_mime=None,
            is_tiny_local=False,
        )
        self.assertIn("ذكر", male_msgs[0].content)

    def test_modular_split_and_tools_count(self) -> None:
        from agent.tools import build_rafeeq_tools

        general_tools = build_rafeeq_tools(
            rag_store=self.rag,
            rank_items_fn=self.agent._rank_items_semantically,
            student_context={"id": 1},
            platform_events=[],
            site_context={},
            cv_preview="",
            collected_memories=[],
            collected_actions=[],
        )
        scoped_tools = build_rafeeq_tools(
            rag_store=self.rag,
            rank_items_fn=self.agent._rank_items_semantically,
            student_context={"id": 1},
            platform_events=[],
            site_context={},
            cv_preview="",
            collected_memories=[],
            collected_actions=[],
            scoped_event={"slug": "ev-1", "title": "EV 1"},
        )
        self.assertEqual(len(general_tools), 31)
        self.assertEqual(len(scoped_tools), 8)

    def test_sqlite_wal_mode_enabled(self) -> None:
        with self.rag._connect() as conn:
            mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
        self.assertEqual(str(mode).lower(), "wal")

    def test_cv_analyzer_scanned_pdf_and_expanded_skills(self) -> None:
        from unittest.mock import AsyncMock, patch
        from agent.cv_analyzer import _heuristic_extract_cv, analyze_cv_and_gaps

        heur = _heuristic_extract_cv("Omar\nSoftware Testing & QA Engineer\nSkills: Next.js, CI/CD, Prompt Engineering")
        self.assertEqual(heur["major"], "it")
        self.assertIn("Next.js", heur["skills"])
        self.assertIn("CI/CD", heur["skills"])
        self.assertIn("Prompt Engineering", heur["skills"])

        fake_provider = {"id": "gemini", "key": "fake-key-for-test", "model": "gemini-flash-lite-latest", "on": True}
        mocked = AsyncMock(return_value={
            "name": "Lujain",
            "headline": "AI Developer",
            "major": "data_ai",
            "city": "amman",
            "location": "Amman, Jordan",
            "skills": ["Python", "RAG"],
            "interests": ["AI"],
            "experience": [],
            "projects": [],
            "courses": [],
        })
        with patch("agent.cv_analyzer.extract_text_from_bytes", return_value="Canva Page 1"), \
             patch("agent.cv_analyzer._gemini_json_generate", mocked):
            res = asyncio.run(analyze_cv_and_gaps(
                file_bytes=b"%PDF-1.4 scanned",
                filename="scanned_cv.pdf",
                existing_profile={},
                language="ar",
                hub_store=None,
                provider=fake_provider,
            ))
        self.assertTrue(res["ok"])
        self.assertTrue(res["used_ai"])
        self.assertEqual(res["extracted"]["name"], "Lujain")
        self.assertTrue(mocked.await_count >= 1)

    def test_strict_allowlist_and_scoped_guardrails(self) -> None:
        # Arbitrary out-of-scope trivia/life questions must be blocked by allowlist even without explicit blacklist words
        for off_q in (
            "من هو مخترع المصباح الكهربائي؟",
            "كم عدد سكان البرازيل؟",
            "أعطيني وصفة كبسة عشان أسويها في فعالية",
            "احكيلي نكتة عن البرمجة",
            "How do I train a stray cat at home?",
        ):
            self.assertTrue(_is_outside_allowed_scope(_norm_ar(off_q)), msg=f"Expected block for: {off_q}")
            res = asyncio.run(
                self.agent.run(
                    message=off_q,
                    history=[],
                    long_term_memories=[],
                    student_context={"id": 11, "name": "لجين"},
                    platform_events=[],
                    reply_to=None,
                    language="ar",
                    provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
                )
            )
            self.assertEqual(res["tools_used"], ["scope_guard"], msg=f"Expected scope_guard for: {off_q}")

        # Legitimate greetings, tech, career, and event questions remain allowed
        for ok_q in (
            "مرحبا كيفك",
            "أهلاً رفيق شو أخبارك",
            "بدي أطور من حالي شو تنصحني؟",
            "شو الفرق بين Docker و Kubernetes؟",
            "كيف أستعد لمقابلة عمل كمطور باك اند؟",
            "ما هي لغة Rust؟",
            "بدي دورة برمجة تطبيق وصفات طبخ",
        ):
            self.assertFalse(_is_outside_allowed_scope(_norm_ar(ok_q)), msg=f"False positive block on: {ok_q}")

        # Scoped event popup blocks unrelated questions BEFORE calling LLM
        scoped_off = asyncio.run(
            self.agent.run(
                message="اقترح لي وصفة قهوة أو احكيلي نكتة",
                history=[],
                long_term_memories=[],
                student_context={"id": 11, "name": "لجين"},
                platform_events=[],
                event_scope={"slug": "ai-rag-hackathon", "title": "AI & RAG Hackathon"},
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            )
        )
        self.assertEqual(scoped_off["mode"], "fast-path")
        self.assertEqual(scoped_off["tools_used"], ["scope_guard"])
        self.assertIn("AI & RAG Hackathon", scoped_off["reply"])

    def test_translator_detection_static_map_and_cache(self) -> None:
        import tempfile
        from pathlib import Path
        from agent.translator import TranslateCache, needs_translation, translate_batch

        self.assertTrue(needs_translation("مؤتمر الذكاء الاصطناعي الأردني", "en"))
        self.assertTrue(needs_translation("دورة Machine Learning التطبيقية", "en"))
        self.assertFalse(needs_translation("AI & RAG Hackathon 2027", "en"))
        self.assertFalse(needs_translation("EVENTIFY", "ar"))
        self.assertTrue(needs_translation("Online", "ar"))

        with tempfile.TemporaryDirectory() as td:
            tmp_cache = TranslateCache(db_path=Path(td) / "tr_test.sqlite")
            tmp_cache.put_many({"هاكاثون تجريبي": "Test Hackathon"}, "en")
            self.assertEqual(tmp_cache.get_many(["هاكاثون تجريبي"], "en"), {"هاكاثون تجريبي": "Test Hackathon"})

        res = asyncio.run(
            translate_batch(
                ["عمّان، الأردن", "AI & RAG Hackathon", "EVENTIFY"],
                target_lang="en",
            )
        )
        self.assertEqual(res["عمّان، الأردن"], "Amman, Jordan")
        self.assertEqual(res["AI & RAG Hackathon"], "AI & RAG Hackathon")
        self.assertEqual(res["EVENTIFY"], "EVENTIFY")

    def test_adaptive_tool_selection_for_speed(self) -> None:
        from agent.tools import build_rafeeq_tools

        all_tools = build_rafeeq_tools(
            rag_store=self.rag,
            rank_items_fn=self.agent._rank_items_semantically,
            student_context={"id": 1},
            platform_events=[],
            site_context={},
            cv_preview="",
            collected_memories=[],
            collected_actions=[],
        )
        qa_tools = self.agent._select_tools_for_turn(
            all_tools,
            message="ما هي أفضل المسابقات المناسبة لتخصصي؟",
            history=[],
            scoped_event=None,
        )
        action_tools = self.agent._select_tools_for_turn(
            all_tools,
            message="سجلني في مسابقة الذكاء الاصطناعي",
            history=[],
            scoped_event=None,
        )
        self.assertEqual(len(qa_tools), 7)
        self.assertEqual(len(action_tools), 31)
        self.assertFalse(self.agent._needs_tools_for_turn(message="اقترح لي ورشة مناسبة للباك إند", history=[]))
        self.assertFalse(self.agent._needs_tools_for_turn(message="كيف اسجل في مسابقة؟", history=[]))
        self.assertTrue(self.agent._needs_tools_for_turn(message="سجلني في مسابقة الذكاء الاصطناعي", history=[]))

        greet_res = asyncio.run(
            self.agent.run(
                message="مرحبا",
                history=[],
                long_term_memories=[],
                student_context={"id": 1, "name": "لجين"},
                platform_events=[],
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            )
        )
        self.assertEqual(greet_res["mode"], "fast-path")

        list_res = asyncio.run(
            self.agent.run(
                message="شو الفعاليات المتاحة؟",
                history=[],
                long_term_memories=[],
                student_context={"id": 1, "name": "لجين"},
                platform_events=[{"slug": "ev-1", "title": "هاكاثون الذكاء الاصطناعي", "type": "competition"}],
                reply_to=None,
                language="ar",
                provider={"id": "gemini", "model": "gemini-flash-lite-latest"},
            )
        )
        self.assertEqual(list_res["mode"], "fast-path")
        self.assertIn("هاكاثون الذكاء الاصطناعي", list_res["reply"])


if __name__ == "__main__":
    unittest.main()
