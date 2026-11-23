import logging
from typing import List, Dict, Any
from .seed_data import SEED_DOCUMENTS

logger = logging.getLogger("rag_engine")

class SimpleRAGEngine:
    def __init__(self):
        self.documents: List[Dict[str, Any]] = list(SEED_DOCUMENTS)
        self.vectorizer = None
        self.doc_vectors = None
        self._init_index()

    def _init_index(self):
        try:
            from sklearn.feature_extraction.text import TfidfVectorizer
            corpus = [f"{doc['title']} {doc['content']}" for doc in self.documents]
            self.vectorizer = TfidfVectorizer(ngram_range=(1, 2))
            self.doc_vectors = self.vectorizer.fit_transform(corpus)
            logger.info(f"RAG Engine: indexed {len(self.documents)} documents with TF-IDF vectors.")
        except Exception as e:
            logger.warning(f"Could not initialize TF-IDF index ({e}). Using keyword scoring.")
            self.vectorizer = None

    def add_document(self, doc_id: str, title: str, content: str, category: str = "general", metadata: Dict = None):
        # Prevent duplicates by updating existing doc if id matches
        existing_idx = next((i for i, d in enumerate(self.documents) if d["id"] == doc_id), None)
        doc_entry = {
            "id": doc_id,
            "title": title,
            "content": content,
            "category": category,
            "metadata": metadata or {}
        }
        if existing_idx is not None:
            self.documents[existing_idx] = doc_entry
        else:
            self.documents.append(doc_entry)
        self._init_index()

    def search(self, query: str, top_k: int = 3) -> List[Dict[str, Any]]:
        if not query.strip():
            return []

        # 1. TF-IDF Cosine Similarity
        if self.vectorizer is not None and self.doc_vectors is not None:
            try:
                from sklearn.metrics.pairwise import cosine_similarity
                query_vec = self.vectorizer.transform([query])
                scores = cosine_similarity(query_vec, self.doc_vectors)[0]
                
                # Pair with index and sort descending
                ranked_indices = scores.argsort()[::-1][:top_k]
                results = []
                for idx in ranked_indices:
                    if scores[idx] > 0.04:
                        doc = dict(self.documents[idx])
                        doc["relevance_score"] = float(round(scores[idx], 4))
                        results.append(doc)
                return results
            except Exception as e:
                logger.error(f"Error in vector similarity search: {e}")

        # 2. Simple keyword matching fallback
        query_words = set(query.lower().split())
        scored_docs = []
        for doc in self.documents:
            text = f"{doc['title']} {doc['content']}".lower()
            matches = sum(1 for w in query_words if w in text)
            if matches > 0:
                d = dict(doc)
                d["relevance_score"] = matches / max(len(query_words), 1)
                scored_docs.append(d)
        
        scored_docs.sort(key=lambda x: x["relevance_score"], reverse=True)
        return scored_docs[:top_k]

rag_engine = SimpleRAGEngine()
