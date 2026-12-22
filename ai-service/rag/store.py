import json
import math
import uuid
from collections import Counter
from typing import Callable, Optional
import numpy as np

from config import INDEX_FILE, SEED_FILE
from rag.text_utils import chunk_text, tokenize


class SimpleRagStore:
    """Bilingual (AR/EN) simple RAG store combining vector cosine similarity and BM25."""

    def __init__(self) -> None:
        self.documents: list[dict] = []
        self.chunks: list[dict] = []
        self._load_or_seed()

    def _load_or_seed(self) -> None:
        if INDEX_FILE.exists():
            try:
                data = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
                self.documents = data.get("documents", [])
                self.chunks = data.get("chunks", [])
                if self.documents:
                    return
            except (json.JSONDecodeError, OSError):
                pass

        if SEED_FILE.exists():
            try:
                seeds = json.loads(SEED_FILE.read_text(encoding="utf-8"))
                for doc in seeds:
                    self._insert_document(
                        doc_id=doc.get("id") or f"seed-{uuid.uuid4().hex[:8]}",
                        title=doc.get("title", "Untitled"),
                        category=doc.get("category", "general"),
                        content=doc.get("content", ""),
                        source="seed",
                    )
                self._persist()
            except (json.JSONDecodeError, OSError):
                pass

    def _persist(self) -> None:
        payload = {"documents": self.documents, "chunks": self.chunks}
        INDEX_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    def _insert_document(
        self,
        *,
        doc_id: str,
        title: str,
        category: str,
        content: str,
        source: str = "manual",
    ) -> dict:
        pieces = chunk_text(content)
        for idx, piece in enumerate(pieces):
            self.chunks.append(
                {
                    "chunk_id": f"{doc_id}#c{idx}",
                    "doc_id": doc_id,
                    "title": title,
                    "category": category,
                    "text": piece,
                    "tokens": tokenize(f"{title} {category} {piece}"),
                    "embedding": None,
                }
            )
        doc_record = {
            "id": doc_id,
            "title": title,
            "category": category,
            "source": source,
            "chunk_count": len(pieces),
            "char_count": len(content),
        }
        self.documents.append(doc_record)
        return doc_record

    async def add_document(
        self,
        *,
        title: str,
        content: str,
        category: str = "general",
        source: str = "manual",
        embed_fn: Optional[Callable] = None,
    ) -> dict:
        doc_id = f"doc-{uuid.uuid4().hex[:10]}"
        doc = self._insert_document(
            doc_id=doc_id,
            title=title,
            category=category,
            content=content,
            source=source,
        )
        if embed_fn:
            for chunk in self.chunks:
                if chunk["doc_id"] == doc_id:
                    chunk["embedding"] = await embed_fn(chunk["text"])
        self._persist()
        return doc

    def delete_document(self, doc_id: str) -> bool:
        before = len(self.documents)
        self.documents = [d for d in self.documents if d["id"] != doc_id]
        if len(self.documents) == before:
            return False
        self.chunks = [c for c in self.chunks if c["doc_id"] != doc_id]
        self._persist()
        return True

    async def reindex(self, embed_fn: Optional[Callable] = None) -> dict:
        updated = 0
        if embed_fn:
            for chunk in self.chunks:
                vec = await embed_fn(chunk["text"])
                if vec:
                    chunk["embedding"] = vec
                    updated += 1
            self._persist()
        return {"documents": len(self.documents), "chunks": len(self.chunks), "embedded_chunks": updated}

    def _lexical_scores(self, query_tokens: list[str]) -> list[float]:
        n_docs = len(self.chunks)
        if not n_docs or not query_tokens:
            return [0.0] * n_docs

        df: Counter[str] = Counter()
        lengths = []
        for chunk in self.chunks:
            toks = chunk.get("tokens") or []
            lengths.append(len(toks))
            for term in set(toks):
                df[term] += 1

        avg_len = (sum(lengths) / n_docs) or 1.0
        k1, b = 1.4, 0.75
        raw_scores: list[float] = []

        for idx, chunk in enumerate(self.chunks):
            toks = chunk.get("tokens") or []
            tf = Counter(toks)
            score = 0.0
            for q in query_tokens:
                if tf[q] == 0:
                    continue
                idf = math.log(1.0 + (n_docs - df[q] + 0.5) / (df[q] + 0.5))
                denom = tf[q] + k1 * (1.0 - b + b * (lengths[idx] / avg_len))
                score += idf * ((tf[q] * (k1 + 1.0)) / (denom or 1.0))
            raw_scores.append(score)

        max_s = max(raw_scores) if raw_scores else 0.0
        if max_s <= 0:
            return [0.0] * n_docs
        return [s / max_s for s in raw_scores]

    @staticmethod
    def _cosine(a: list[float], b: list[float]) -> float:
        va = np.asarray(a, dtype=np.float32)
        vb = np.asarray(b, dtype=np.float32)
        na = float(np.linalg.norm(va))
        nb = float(np.linalg.norm(vb))
        if na == 0.0 or nb == 0.0 or va.shape != vb.shape:
            return 0.0
        return max(0.0, float(np.dot(va, vb) / (na * nb)))

    async def search(
        self,
        query: str,
        top_k: int = 3,
        embed_fn: Optional[Callable] = None,
    ) -> list[dict]:
        if not self.chunks:
            return []

        q_tokens = tokenize(query)
        lex_scores = self._lexical_scores(q_tokens)

        q_vec = None
        if embed_fn and any(c.get("embedding") for c in self.chunks):
            q_vec = await embed_fn(query)

        scored: list[tuple[float, dict]] = []
        for idx, chunk in enumerate(self.chunks):
            lex = lex_scores[idx]
            vec_score = self._cosine(q_vec, chunk["embedding"]) if (q_vec and chunk.get("embedding")) else 0.0
            combined = (0.65 * vec_score + 0.35 * lex) if (q_vec and chunk.get("embedding")) else lex
            if combined > 0.04:
                scored.append((combined, chunk))

        scored.sort(key=lambda item: item[0], reverse=True)
        return [
            {
                "chunk_id": chunk["chunk_id"],
                "doc_id": chunk["doc_id"],
                "title": chunk["title"],
                "category": chunk["category"],
                "text": chunk["text"],
                "score": round(score, 4),
            }
            for score, chunk in scored[:top_k]
        ]
