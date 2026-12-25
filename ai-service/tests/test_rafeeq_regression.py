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
    _extract_cv_preview,
    _is_on_topic_for_scoped_fallback,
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

    def test_scoped_event_guardrail(self) -> None:
        ev = {
            "slug": "ai-rag-hackathon",
            "title": "AI & RAG Innovation Hackathon",
            "description": "Build applied RAG agents.",
            "requirements": "Python, LLM",
        }
        self.assertTrue(_is_on_topic_for_scoped_fallback(_AUTO_EVENT_SUMMARY_MARKER.lower(), ev))
        self.assertTrue(_is_on_topic_for_scoped_fallback("شو شروط هذه الفعالية", ev))
        self.assertFalse(_is_on_topic_for_scoped_fallback("أعطني فعاليات ثانية غير هذه", ev))


if __name__ == "__main__":
    unittest.main()
