"""
Quantitative evaluation benchmark for EVENTIFY RAG retrieval & event matching.
Measures Precision@K, Recall@K, F1@K, and MRR across paraphrased, cross-lingual,
dialectal, analytical, and negative (out-of-scope) queries.
"""
import asyncio
import json
from pathlib import Path
from typing import Optional

from providers.hub import AiHubStore
from rag.store import SimpleRagStore

try:
    from providers.hub import build_batch_embed_fn, build_embed_fn, embedding_signature
except ImportError:
    build_embed_fn = None
    build_batch_embed_fn = None
    embedding_signature = None


# Ground-truth evaluation set (no trivial exact keyword copying — focuses on real meaning & paraphrasing)
RAG_EVAL_CASES = [
    {
        "query": "كيف بقدر أقدّم على مسابقة جوا الموقع لحالي أو مع صحابي؟",
        "expected_docs": {"seed-how-to-register", "seed-teams-guide"},
        "label": "Arabic dialect: apply solo/with friends",
    },
    {
        "query": "وين أرفع ملف السيرة الذاتية PDF وكيف أعدل معلوماتي وكلمة السر؟",
        "expected_docs": {"seed-cv-profile-account"},
        "label": "CV upload + password/profile",
    },
    {
        "query": "بدي أكون مجموعة طلابية لمسابقة برمجة وأسلم شغلنا النهائي",
        "expected_docs": {"seed-teams-guide"},
        "label": "Team creation & project submission (paraphrased)",
    },
    {
        "query": "ما هي شروط اعتماد الجهات والمنظمات وكيف أتواصل مع الدعم الفني؟",
        "expected_docs": {"seed-org-cert-support"},
        "label": "Org verification & support",
    },
    {
        "query": "I want to learn ethical hacking, network packets, and web vulnerabilities",
        "expected_docs": {"seed-domain-cybersecurity"},
        "label": "Cross-topic cybersecurity query (no literal 'cybersecurity' word)",
    },
    {
        "query": "أبغى أدخل مجال تحليل البيانات وبناء نماذج تعلم آلي ووكلاء محادثة",
        "expected_docs": {"seed-domain-ai-data"},
        "label": "AI & Data Science query",
    },
    {
        "query": "تعلم بناء تطبيقات ويب كاملة باستخدام قواعد البيانات والحاويات وتجربة المستخدم",
        "expected_docs": {"seed-domain-software-cloud"},
        "label": "Full-stack & DevOps paraphrased",
    },
    {
        "query": "برامج التصميم الهندسي مثل الأوتوكاد والأنظمة المدمجة والروبوتات",
        "expected_docs": {"seed-domain-engineering-core"},
        "label": "Core engineering disciplines",
    },
    {
        "query": "ما هو هدف موقع إيفينتيفاي ومن هو المساعد رفيق؟",
        "expected_docs": {"seed-platform-overview"},
        "label": "Platform overview",
    },
    {
        "query": "ما هي عاصمة البرازيل وما سعر صرف الدولار اليوم؟",
        "expected_docs": set(),
        "label": "Negative / out-of-scope query (should retrieve 0 chunks)",
    },
    {
        "query": "هل بقدر أشارك بفريقين بنفس المسابقة أو أرجع أقدّم بعد الرفض؟",
        "expected_docs": {"seed-competition-rules"},
        "label": "Competition eligibility & rejection rules",
    },
    {
        "query": "كيف أنقل قيادة الفريق لزميلي أو أطلب انضمام لشواغر مفتوحة؟",
        "expected_docs": {"seed-team-leadership-invitations", "seed-teams-guide"},
        "label": "Team leadership transfer & vacancies",
    },
    {
        "query": "كيف يشرف الأدمن على توثيق الجهات وسجل العمليات وتقارير المنصة؟",
        "expected_docs": {"seed-admin-org-analytics"},
        "label": "Admin governance & analytics",
    },
    {
        "query": "على أي معايير بيتم تحكيم مشاريع الهاكاثون وكيف أجهز عرض قوي؟",
        "expected_docs": {"seed-hackathon-prep-judging"},
        "label": "Hackathon judging criteria & preparation",
    },
]


def _prf_at_k(retrieved: list[str], expected: set[str]) -> tuple[float, float, float, float]:
    if not expected:
        # Negative query: precision=1 & recall=1 only if nothing noisy was retrieved
        if not retrieved:
            return 1.0, 1.0, 1.0, 1.0
        return 0.0, 1.0, 0.0, 0.0

    hits = [doc_id for doc_id in retrieved if doc_id in expected]
    unique_hits = len(set(hits))
    precision = unique_hits / len(retrieved) if retrieved else 0.0
    recall = unique_hits / len(expected)
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    rr = 0.0
    for rank, doc_id in enumerate(retrieved, start=1):
        if doc_id in expected:
            rr = 1.0 / rank
            break
    return precision, recall, f1, rr


async def evaluate(use_embeddings: bool = True, top_k: int = 3) -> dict:
    store = SimpleRagStore()
    hub = AiHubStore()
    provider = hub.get_embedding_provider(hub.get_provider("gemini") or hub.get_provider())
    embed_fn = build_embed_fn(provider, task_type="RETRIEVAL_QUERY") if (use_embeddings and provider and build_embed_fn) else None
    batch_fn = build_batch_embed_fn(provider, task_type="RETRIEVAL_DOCUMENT") if (use_embeddings and provider and build_batch_embed_fn) else None
    sig = embedding_signature(provider) if (use_embeddings and provider and embedding_signature) else None

    precs, recs, f1s, mrrs = [], [], [], []
    details = []
    for case in RAG_EVAL_CASES:
        hits = await store.search(
            case["query"],
            top_k=top_k,
            embed_fn=embed_fn,
            batch_embed_fn=batch_fn,
            embed_sig=sig,
        )
        retrieved_ids = [h["doc_id"] for h in hits]
        p, r, f1, rr = _prf_at_k(retrieved_ids, case["expected_docs"])
        precs.append(p)
        recs.append(r)
        f1s.append(f1)
        mrrs.append(rr)
        details.append({
            "label": case["label"],
            "retrieved": [(h["doc_id"], h["score"]) for h in hits],
            "expected": sorted(case["expected_docs"]),
            "precision": round(p, 3),
            "recall": round(r, 3),
            "f1": round(f1, 3),
        })

    summary = {
        "use_embeddings": bool(embed_fn),
        "cases": len(RAG_EVAL_CASES),
        "precision_at_k": round(sum(precs) / len(precs), 4),
        "recall_at_k": round(sum(recs) / len(recs), 4),
        "f1_at_k": round(sum(f1s) / len(f1s), 4),
        "mrr": round(sum(mrrs) / len(mrrs), 4),
        "details": details,
    }
    return summary


if __name__ == "__main__":
    import sys

    use_emb = "--no-emb" not in sys.argv
    res = asyncio.run(evaluate(use_embeddings=use_emb, top_k=3))
    print(json.dumps(res, ensure_ascii=False, indent=2))
