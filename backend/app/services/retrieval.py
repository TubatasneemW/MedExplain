"""Chunk retrieval for the RAG chatbot.

Uses sentence-transformers embeddings only when explicitly enabled with
MEDEXPLAIN_EMBEDDINGS=1 (and the optional extra is installed). Otherwise a
deterministic lexical TF-IDF retrieval implemented with numpy provides the
grounding, fully offline.
"""
import math
import os
import re
from collections import Counter

import numpy as np

_DENSE_ENABLED = os.environ.get("MEDEXPLAIN_EMBEDDINGS", "").strip() == "1"

_STOP = set(
    "a an the of in on at to for and or is are was were be been with by from as that this it its "
    "what does do my me you your i we they he she his her their our us not no can could would should "
    "about into than then so such there here when where which who whom whose how why".split()
)


def _tokens(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower()) if t not in _STOP and len(t) > 1]


class ChunkIndex:
    def __init__(self, chunks: list[dict]):
        self.chunks = chunks
        self._embeddings: np.ndarray | None = None
        self._embedder = None
        self._vocab: list[str] = []
        self._matrix: np.ndarray | None = None
        self._df: Counter | None = None
        self._built = False

    # -- optional dense embeddings -----------------------------------------
    def _try_dense(self) -> bool:
        if not _DENSE_ENABLED or self._embeddings is not None:
            return bool(_DENSE_ENABLED and self._embeddings is not None and self._embeddings.size)
        try:
            from sentence_transformers import SentenceTransformer  # optional extra

            model = SentenceTransformer("all-MiniLM-L6-v2")
            texts = [c["text"] for c in self.chunks]
            if not texts:
                self._embeddings = np.zeros((0, 1))
                return False
            self._embeddings = model.encode(texts, normalize_embeddings=True)
            return True
        except Exception:
            self._embeddings = np.zeros((0, 1))
            return False

    # -- lexical fallback ------------------------------------------------------
    def _build_lexical(self) -> None:
        docs_tokens = [_tokens(c["text"]) for c in self.chunks]
        df: Counter = Counter()
        for toks in docs_tokens:
            df.update(set(toks))
        self._df = df
        vocab = sorted(df.keys())
        self._vocab = vocab
        pos = {v: i for i, v in enumerate(vocab)}
        n_docs = max(1, len(docs_tokens))
        mat = np.zeros((n_docs, len(vocab)), dtype=np.float32)
        for i, toks in enumerate(docs_tokens):
            counts = Counter(toks)
            for tok, cnt in counts.items():
                j = pos.get(tok)
                if j is not None:
                    idf = math.log((n_docs + 1) / (df[tok] + 1)) + 1.0
                    mat[i, j] = (1.0 + math.log(cnt)) * idf
        norms = np.linalg.norm(mat, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        self._matrix = mat / norms
        self._built = True

    def search(self, query: str, k: int = 6) -> list[dict]:
        if not self.chunks:
            return []
        if _DENSE_ENABLED and self._try_dense():
            from sentence_transformers import SentenceTransformer  # optional

            model = self._embedder or SentenceTransformer("all-MiniLM-L6-v2")
            self._embedder = model
            q = model.encode([query], normalize_embeddings=True)
            scores = (self._embeddings @ q.T).ravel()
            top = np.argsort(-scores)[:k]
            return [dict(self.chunks[i], score=float(scores[i])) for i in top if scores[i] > 0.05]
        if not self._built:
            self._build_lexical()
        q_counts = Counter(_tokens(query))
        if not self._vocab:
            return []
        qvec = np.zeros(len(self._vocab), dtype=np.float32)
        pos = {v: i for i, v in enumerate(self._vocab)}
        n_docs = max(1, len(self.chunks))
        for tok, cnt in q_counts.items():
            j = pos.get(tok)
            if j is not None:
                idf = math.log((n_docs + 1) / (self._df[tok] + 1)) + 1.0
                qvec[j] = (1.0 + math.log(cnt)) * idf
        qnorm = np.linalg.norm(qvec) or 1.0
        scores = (self._matrix @ (qvec / qnorm)).ravel()
        top = np.argsort(-scores)[:k]
        return [dict(self.chunks[i], score=float(scores[i])) for i in top if scores[i] > 0.02]
