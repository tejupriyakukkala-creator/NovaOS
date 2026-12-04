import hashlib
import logging
import math
import re
from typing import Any, Optional

from qdrant_client import QdrantClient, models

from app.core.config import get_settings

logger = logging.getLogger("novaos.vector")
EMBEDDING_DIM = 128


def compute_embedding(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    """Generate a deterministic, normalized semantic vector using word and character n-gram hashing."""
    vec = [0.0] * dim
    cleaned = re.sub(r"[^a-z0-9\s]", " ", (text or "").lower())
    tokens = [t for t in cleaned.split() if len(t) > 1]
    if not tokens:
        vec[0] = 1.0
        return vec

    features: list[tuple[str, float]] = []
    for tok in tokens:
        features.append((f"w:{tok}", 1.5))
        if len(tok) >= 4:
            for i in range(len(tok) - 2):
                features.append((f"c:{tok[i:i+3]}", 0.5))
    for i in range(len(tokens) - 1):
        features.append((f"bg:{tokens[i]}_{tokens[i+1]}", 1.2))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


class VectorMemoryStore:
    """Qdrant-backed semantic memory store with strict per-user isolation."""

    def __init__(self, client: Optional[QdrantClient] = None, collection_name: Optional[str] = None):
        settings = get_settings()
        self.collection_name = collection_name or settings.qdrant_collection
        self._client = client
        self._mode_label = "uninitialized"

    @property
    def client(self) -> QdrantClient:
        if self._client is None:
            self._client = self._connect()
        self._ensure_collection(self._client)
        return self._client

    def _connect(self) -> QdrantClient:
        settings = get_settings()
        mode = settings.qdrant_mode.lower()
        if mode == "server":
            client = QdrantClient(
                url=settings.qdrant_url,
                api_key=settings.qdrant_api_key or None,
                timeout=3.0,
            )
            client.get_collections()
            self._mode_label = f"qdrant-server:{settings.qdrant_url}"
            return client

        if mode == "auto":
            try:
                client = QdrantClient(
                    url=settings.qdrant_url,
                    api_key=settings.qdrant_api_key or None,
                    timeout=1.5,
                )
                client.get_collections()
                self._mode_label = f"qdrant-server:{settings.qdrant_url}"
                return client
            except Exception as exc:
                logger.info("Qdrant server unreachable (%s); using persistent local Qdrant store.", exc)

        client = QdrantClient(path=settings.qdrant_local_path)
        self._mode_label = f"qdrant-local:{settings.qdrant_local_path}"
        return client

    def _ensure_collection(self, client: QdrantClient) -> None:
        existing = {c.name for c in client.get_collections().collections}
        if self.collection_name not in existing:
            client.create_collection(
                collection_name=self.collection_name,
                vectors_config=models.VectorParams(
                    size=EMBEDDING_DIM,
                    distance=models.Distance.COSINE,
                ),
            )

    def status(self) -> dict[str, Any]:
        try:
            _ = self.client
            return {"status": "healthy", "mode": self._mode_label, "collection": self.collection_name}
        except Exception as exc:
            return {"status": "degraded", "mode": self._mode_label, "error": str(exc)}

    def upsert_memory(
        self,
        memory_id: str,
        user_id: str,
        title: str,
        content: str,
        memory_type: str,
        tags: list[str],
    ) -> str:
        vector = compute_embedding(f"{title} {content} {' '.join(tags)}")
        self.client.upsert(
            collection_name=self.collection_name,
            points=[
                models.PointStruct(
                    id=memory_id,
                    vector=vector,
                    payload={
                        "memory_id": memory_id,
                        "user_id": user_id,
                        "title": title,
                        "content": content,
                        "memory_type": memory_type,
                        "tags": tags,
                    },
                )
            ],
        )
        return memory_id

    def search_memories(
        self,
        user_id: str,
        query: str,
        limit: int = 5,
        memory_type: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        query_vec = compute_embedding(query)
        must_conditions: list[models.Condition] = [
            models.FieldCondition(key="user_id", match=models.MatchValue(value=user_id))
        ]
        if memory_type:
            must_conditions.append(
                models.FieldCondition(key="memory_type", match=models.MatchValue(value=memory_type))
            )

        response = self.client.query_points(
            collection_name=self.collection_name,
            query=query_vec,
            query_filter=models.Filter(must=must_conditions),
            limit=limit,
            with_payload=True,
        )
        results: list[dict[str, Any]] = []
        for point in response.points:
            payload = point.payload or {}
            if payload.get("user_id") != user_id:
                continue
            results.append(
                {
                    "memory_id": payload.get("memory_id", str(point.id)),
                    "title": payload.get("title", ""),
                    "content": payload.get("content", ""),
                    "memory_type": payload.get("memory_type", "long_term"),
                    "tags": payload.get("tags", []),
                    "score": round(float(point.score), 4),
                }
            )
        return results

    def delete_memory(self, memory_id: str, user_id: str) -> None:
        self.client.delete(
            collection_name=self.collection_name,
            points_selector=models.FilterSelector(
                filter=models.Filter(
                    must=[
                        models.FieldCondition(key="user_id", match=models.MatchValue(value=user_id)),
                        models.FieldCondition(key="memory_id", match=models.MatchValue(value=memory_id)),
                    ]
                )
            ),
        )


_vector_store: Optional[VectorMemoryStore] = None


def get_vector_store() -> VectorMemoryStore:
    global _vector_store
    if _vector_store is None:
        _vector_store = VectorMemoryStore()
    return _vector_store


def set_vector_store(store: VectorMemoryStore) -> None:
    global _vector_store
    _vector_store = store

