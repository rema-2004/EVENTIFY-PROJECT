import json
import math
import sqlite3
import uuid
from collections import Counter
from typing import Callable, Optional
import numpy as np

from config import INDEX_FILE, SEED_FILE, VECTOR_DB_FILE
from rag.text_utils import chunk_text, expand_query_tokens, tokenize


class SimpleRagStore:
    """
    Bilingual (AR/EN) scalable hybrid RAG store:
    - Persists documents, chunks, and float32 vector BLOBs in SQLite (`rag_vectors.sqlite`).
    - Auto-migrates existing `vector_index.json` and syncs `seed_knowledge.json`.
    - Combines vectorized NumPy cosine similarity (0.78) + calibrated BM25 (0.22).
    """

    def __init__(self) -> None:
        self.documents: list[dict] = []
        self.chunks: list[dict] = []
        self.embedding_model: Optional[str] = None
        self._vec_matrix: Optional[np.ndarray] = None
        self._vec_indices: list[int] = []
        self._chunk_tf: list[Counter[str]] = []
        self._chunk_lengths: list[int] = []
        self._doc_freq: Counter[str] = Counter()
        self._avg_len: float = 1.0
        self._init_db()
        self._load_or_seed()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(VECTOR_DB_FILE), timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=5000;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS meta (
                    k TEXT PRIMARY KEY,
                    v TEXT
                );
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL,
                    source TEXT NOT NULL,
                    chunk_count INTEGER NOT NULL DEFAULT 1,
                    char_count INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS chunks (
                    chunk_id TEXT PRIMARY KEY,
                    doc_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL,
                    text TEXT NOT NULL,
                    embedding BLOB,
                    FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON chunks(doc_id);
                """
            )

    @staticmethod
    def _pack_vec(vec: Optional[list[float]]) -> Optional[bytes]:
        if not vec:
            return None
        return np.asarray(vec, dtype=np.float32).tobytes()

    @staticmethod
    def _unpack_vec(blob: Optional[bytes]) -> Optional[list[float]]:
        if not blob:
            return None
        return np.frombuffer(blob, dtype=np.float32).tolist()

    def _rebuild_memory_cache(self) -> None:
        vecs: list[np.ndarray] = []
        indices: list[int] = []
        chunk_tf: list[Counter[str]] = []
        chunk_lengths: list[int] = []
        doc_freq: Counter[str] = Counter()
        dim: Optional[int] = None
        for idx, chunk in enumerate(self.chunks):
            tokens = tokenize(
                f"{chunk.get('title', '')} {chunk.get('category', '')} {chunk.get('text', '')}"
            )
            chunk["tokens"] = tokens
            chunk_tf.append(Counter(tokens))
            chunk_lengths.append(len(tokens))
            for term in set(tokens):
                doc_freq[term] += 1
            emb = chunk.get("embedding")
            if emb:
                arr = np.asarray(emb, dtype=np.float32)
                norm = float(np.linalg.norm(arr))
                if norm > 0.0 and (dim is None or arr.shape[0] == dim):
                    dim = arr.shape[0]
                    vecs.append(arr / norm)
                    indices.append(idx)
        self._vec_matrix = np.vstack(vecs) if vecs else None
        self._vec_indices = indices
        self._chunk_tf = chunk_tf
        self._chunk_lengths = chunk_lengths
        self._doc_freq = doc_freq
        self._avg_len = (sum(chunk_lengths) / len(chunk_lengths)) if chunk_lengths else 1.0

    def _load_from_sqlite(self) -> None:
        with self._connect() as conn:
            row = conn.execute("SELECT v FROM meta WHERE k = 'embedding_model'").fetchone()
            self.embedding_model = row["v"] if row else None
            self.documents = [
                dict(r)
                for r in conn.execute(
                    "SELECT id, title, category, source, chunk_count, char_count FROM documents ORDER BY rowid"
                ).fetchall()
            ]
            self.chunks = [
                {
                    "chunk_id": r["chunk_id"],
                    "doc_id": r["doc_id"],
                    "title": r["title"],
                    "category": r["category"],
                    "text": r["text"],
                    "tokens": [],
                    "embedding": self._unpack_vec(r["embedding"]),
                }
                for r in conn.execute(
                    "SELECT chunk_id, doc_id, title, category, text, embedding FROM chunks ORDER BY rowid"
                ).fetchall()
            ]
        self._rebuild_memory_cache()

    def _save_document_to_sqlite(self, doc_record: dict, doc_chunks: list[dict]) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO documents (id, title, category, source, chunk_count, char_count) VALUES (?, ?, ?, ?, ?, ?)",
                (
                    doc_record["id"],
                    doc_record["title"],
                    doc_record["category"],
                    doc_record["source"],
                    doc_record["chunk_count"],
                    doc_record["char_count"],
                ),
            )
            for c in doc_chunks:
                conn.execute(
                    "INSERT OR REPLACE INTO chunks (chunk_id, doc_id, title, category, text, embedding) VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        c["chunk_id"],
                        c["doc_id"],
                        c["title"],
                        c["category"],
                        c["text"],
                        self._pack_vec(c.get("embedding")),
                    ),
                )

    def _persist(self) -> None:
        with self._connect() as conn:
            if self.embedding_model:
                conn.execute(
                    "INSERT OR REPLACE INTO meta (k, v) VALUES ('embedding_model', ?)",
                    (self.embedding_model,),
                )
            conn.execute("DELETE FROM chunks")
            conn.execute("DELETE FROM documents")
            for d in self.documents:
                conn.execute(
                    "INSERT INTO documents (id, title, category, source, chunk_count, char_count) VALUES (?, ?, ?, ?, ?, ?)",
                    (d["id"], d["title"], d["category"], d["source"], d["chunk_count"], d["char_count"]),
                )
            for c in self.chunks:
                conn.execute(
                    "INSERT INTO chunks (chunk_id, doc_id, title, category, text, embedding) VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        c["chunk_id"],
                        c["doc_id"],
                        c["title"],
                        c["category"],
                        c["text"],
                        self._pack_vec(c.get("embedding")),
                    ),
                )
        self._rebuild_memory_cache()

    def _load_or_seed(self) -> None:
        self._load_from_sqlite()

        # One-time migration from legacy vector_index.json if SQLite vector DB is empty
        if not self.documents and INDEX_FILE.exists():
            try:
                data = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
                self.documents = data.get("documents", [])
                self.chunks = data.get("chunks", [])
                self.embedding_model = data.get("embedding_model")
                if self.documents:
                    self._persist()
            except (json.JSONDecodeError, OSError):
                self.documents = []
                self.chunks = []

        self._sync_seed_documents()

    def _sync_seed_documents(self) -> bool:
        """Insert missing seed docs and refresh any seed doc whose text changed in seed_knowledge.json."""
        if not SEED_FILE.exists():
            return False
        try:
            seeds = json.loads(SEED_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return False

        docs_by_id = {d.get("id"): d for d in self.documents}
        chunks_by_doc: dict[str, list[dict]] = {}
        for c in self.chunks:
            chunks_by_doc.setdefault(c.get("doc_id", ""), []).append(c)

        changed = False
        for doc in seeds:
            doc_id = doc.get("id") or f"seed-{uuid.uuid4().hex[:8]}"
            title = doc.get("title", "Untitled")
            category = doc.get("category", "general")
            content = doc.get("content", "")

            existing_doc = docs_by_id.get(doc_id)
            if existing_doc:
                existing_joined = "\n\n".join(c.get("text", "") for c in chunks_by_doc.get(doc_id, []))
                if (
                    existing_doc.get("title") == title
                    and existing_doc.get("category") == category
                    and existing_doc.get("char_count") == len(content)
                    and content[:120] in existing_joined
                ):
                    continue
                self.delete_document(doc_id)

            rec, new_chunks = self._insert_document(
                doc_id=doc_id,
                title=title,
                category=category,
                content=content,
                source="seed",
            )
            self._save_document_to_sqlite(rec, new_chunks)
            changed = True

        if changed:
            self._rebuild_memory_cache()
        return changed

    @staticmethod
    def _chunk_embed_text(chunk: dict) -> str:
        return f"{chunk.get('title', '')} ({chunk.get('category', 'general')})\n{chunk.get('text', '')}".strip()

    def _insert_document(
        self,
        *,
        doc_id: str,
        title: str,
        category: str,
        content: str,
        source: str = "manual",
    ) -> tuple[dict, list[dict]]:
        pieces = chunk_text(content)
        created_chunks: list[dict] = []
        for idx, piece in enumerate(pieces):
            chunk = {
                "chunk_id": f"{doc_id}#c{idx}",
                "doc_id": doc_id,
                "title": title,
                "category": category,
                "text": piece,
                "tokens": tokenize(f"{title} {category} {piece}"),
                "embedding": None,
            }
            self.chunks.append(chunk)
            created_chunks.append(chunk)
        doc_record = {
            "id": doc_id,
            "title": title,
            "category": category,
            "source": source,
            "chunk_count": len(pieces),
            "char_count": len(content),
        }
        self.documents.append(doc_record)
        return doc_record, created_chunks

    async def _ensure_chunk_embeddings(
        self,
        *,
        embed_fn: Optional[Callable] = None,
        batch_embed_fn: Optional[Callable] = None,
        embed_sig: Optional[str] = None,
    ) -> None:
        if not self.chunks or (not embed_fn and not batch_embed_fn):
            return

        model_changed = bool(embed_sig and self.embedding_model != embed_sig)
        target_indices = [
            idx for idx, c in enumerate(self.chunks) if model_changed or not c.get("embedding")
        ]
        if not target_indices:
            return

        texts = [self._chunk_embed_text(self.chunks[idx]) for idx in target_indices]
        vectors = await batch_embed_fn(texts) if batch_embed_fn else [await embed_fn(t) for t in texts]

        updated = 0
        with self._connect() as conn:
            for idx, vec in zip(target_indices, vectors):
                if vec:
                    self.chunks[idx]["embedding"] = vec
                    conn.execute(
                        "UPDATE chunks SET embedding = ? WHERE chunk_id = ?",
                        (self._pack_vec(vec), self.chunks[idx]["chunk_id"]),
                    )
                    updated += 1
            if updated > 0 and embed_sig:
                self.embedding_model = embed_sig
                conn.execute(
                    "INSERT OR REPLACE INTO meta (k, v) VALUES ('embedding_model', ?)",
                    (embed_sig,),
                )
        if updated > 0:
            self._rebuild_memory_cache()

    async def add_document(
        self,
        *,
        title: str,
        content: str,
        category: str = "general",
        source: str = "manual",
        embed_fn: Optional[Callable] = None,
        batch_embed_fn: Optional[Callable] = None,
        embed_sig: Optional[str] = None,
    ) -> dict:
        doc_id = f"doc-{uuid.uuid4().hex[:10]}"
        doc, new_chunks = self._insert_document(
            doc_id=doc_id,
            title=title,
            category=category,
            content=content,
            source=source,
        )
        if new_chunks and (batch_embed_fn or embed_fn):
            texts = [self._chunk_embed_text(c) for c in new_chunks]
            vecs = await batch_embed_fn(texts) if batch_embed_fn else [await embed_fn(t) for t in texts]
            for c, v in zip(new_chunks, vecs):
                if v:
                    c["embedding"] = v
            if embed_sig and any(vecs):
                self.embedding_model = embed_sig
        self._save_document_to_sqlite(doc, new_chunks)
        self._rebuild_memory_cache()
        return doc

    def delete_document(self, doc_id: str) -> bool:
        before = len(self.documents)
        self.documents = [d for d in self.documents if d["id"] != doc_id]
        if len(self.documents) == before:
            return False
        self.chunks = [c for c in self.chunks if c["doc_id"] != doc_id]
        with self._connect() as conn:
            conn.execute("DELETE FROM chunks WHERE doc_id = ?", (doc_id,))
            conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
        self._rebuild_memory_cache()
        return True

    async def reindex(
        self,
        embed_fn: Optional[Callable] = None,
        batch_embed_fn: Optional[Callable] = None,
        embed_sig: Optional[str] = None,
    ) -> dict:
        self._sync_seed_documents()
        updated = 0
        if self.chunks and (batch_embed_fn or embed_fn):
            texts = [self._chunk_embed_text(c) for c in self.chunks]
            vecs = await batch_embed_fn(texts) if batch_embed_fn else [await embed_fn(t) for t in texts]
            for chunk, vec in zip(self.chunks, vecs):
                if vec:
                    chunk["embedding"] = vec
                    updated += 1
            if embed_sig and updated > 0:
                self.embedding_model = embed_sig
        self._persist()
        return {"documents": len(self.documents), "chunks": len(self.chunks), "embedded_chunks": updated}

    def _lexical_scores(self, query: str) -> list[float]:
        n_docs = len(self.chunks)
        base_tokens = tokenize(query)
        expanded_tokens = expand_query_tokens(query)
        if not n_docs or not expanded_tokens:
            return [0.0] * n_docs

        base_set = set(base_tokens)
        weighted_terms: list[tuple[str, float]] = []
        seen_q: set[str] = set()
        for q in expanded_tokens:
            if q in seen_q:
                continue
            seen_q.add(q)
            weighted_terms.append((q, 1.0 if q in base_set else 0.45))

        df = self._doc_freq
        lengths = self._chunk_lengths
        avg_len = self._avg_len or 1.0
        k1, b = 1.4, 0.75
        scores: list[float] = []

        for idx in range(n_docs):
            tf = self._chunk_tf[idx]
            raw = 0.0
            for q, weight in weighted_terms:
                if tf[q] == 0:
                    continue
                idf = math.log(1.0 + (n_docs - df[q] + 0.5) / (df[q] + 0.5))
                denom = tf[q] + k1 * (1.0 - b + b * (lengths[idx] / avg_len))
                raw += weight * idf * ((tf[q] * (k1 + 1.0)) / (denom or 1.0))
            calibrated = raw / (raw + 3.2) if raw > 0.0 else 0.0
            scores.append(calibrated)

        return scores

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
        batch_embed_fn: Optional[Callable] = None,
        embed_sig: Optional[str] = None,
    ) -> list[dict]:
        if not self.chunks or not str(query or "").strip():
            return []

        await self._ensure_chunk_embeddings(
            embed_fn=embed_fn,
            batch_embed_fn=batch_embed_fn,
            embed_sig=embed_sig,
        )

        lex_scores = self._lexical_scores(query)

        q_vec = None
        if embed_fn and self._vec_matrix is not None:
            q_vec = await embed_fn(query)

        vec_map: dict[int, float] = {}
        has_vec = False
        if q_vec and self._vec_matrix is not None:
            qv = np.asarray(q_vec, dtype=np.float32)
            q_norm = float(np.linalg.norm(qv))
            if q_norm > 0.0 and qv.shape[0] == self._vec_matrix.shape[1]:
                sims = np.clip(self._vec_matrix @ (qv / q_norm), 0.0, 1.0)
                for pos, sim in zip(self._vec_indices, sims.tolist()):
                    vec_map[pos] = float(sim)
                has_vec = True

        candidates: list[tuple[float, float, float, dict]] = []
        for idx, chunk in enumerate(self.chunks):
            lex = lex_scores[idx]
            vec_score = vec_map.get(idx, 0.0)
            combined = (0.78 * vec_score + 0.22 * lex) if (has_vec and idx in vec_map) else lex
            candidates.append((combined, vec_score, lex, chunk))

        candidates.sort(key=lambda item: item[0], reverse=True)
        if not candidates:
            return []

        top_combined, top_vec, _, _ = candidates[0]
        if has_vec:
            if top_vec < 0.56 and top_combined < 0.50:
                return []
            min_keep = max(0.50, top_combined - 0.055)
        else:
            if top_combined < 0.28:
                return []
            min_keep = max(0.28, top_combined * 0.86)

        filtered: list[tuple[float, dict]] = []
        for combined, _, _, chunk in candidates[:top_k]:
            if combined < min_keep:
                continue
            filtered.append((combined, chunk))

        return [
            {
                "chunk_id": chunk["chunk_id"],
                "doc_id": chunk["doc_id"],
                "title": chunk["title"],
                "category": chunk["category"],
                "text": chunk["text"],
                "score": round(score, 4),
            }
            for score, chunk in filtered
        ]
