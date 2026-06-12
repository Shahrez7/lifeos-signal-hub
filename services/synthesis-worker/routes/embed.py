import os
import uuid
from typing import List

import asyncpg
import httpx
import meilisearch
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from qdrant_client import QdrantClient
from qdrant_client.models import PointStruct

router = APIRouter()

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
QDRANT_URL = os.environ.get("QDRANT_URL", "http://localhost:6333")
QDRANT_COLLECTION = os.environ.get("QDRANT_COLLECTION", "signals")
LITELLM_URL = os.environ.get("AI_GATEWAY_URL", "http://localhost:4000")
LITELLM_KEY = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "text-embedding-3-small")
EMBEDDING_DIM = int(os.environ.get("EMBEDDING_DIM", "1536"))
MEILI_URL = os.environ.get("MEILISEARCH_URL", "http://localhost:7700")
MEILI_KEY = os.environ.get("MEILISEARCH_MASTER_KEY", "lifeos-meilisearch-dev")
COSINE_DUP_THRESHOLD = 0.92


class EmbedRequest(BaseModel):
    signal_ids: List[str] = []


@router.post("/embed")
async def embed_signals(req: EmbedRequest):
    if not DATABASE_URL.startswith(("postgresql://", "postgres://")):
        raise HTTPException(status_code=500, detail="DATABASE_URL is missing or invalid")

    try:
        conn = await asyncpg.connect(DATABASE_URL)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"database connect failed: {e}") from e

    try:
        if req.signal_ids:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw, s.category, s.published_at,
                          src.name AS source
                   FROM signals s LEFT JOIN sources src ON s.source_id = src.id
                   WHERE s.id = ANY($1::uuid[])""",
                [uuid.UUID(sid) for sid in req.signal_ids],
            )
        else:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw, s.category, s.published_at,
                          src.name AS source
                   FROM signals s LEFT JOIN sources src ON s.source_id = src.id
                   WHERE s.embedded_at IS NULL
                   ORDER BY s.ingested_at DESC LIMIT 200"""
            )

        if not rows:
            return {"embedded": 0}

        texts = [f"{r['title']}. {r['summary_raw'] or ''}".strip() for r in rows]

        try:
            async with httpx.AsyncClient(timeout=120) as client:
                resp = await client.post(
                    f"{LITELLM_URL}/v1/embeddings",
                    headers={"Authorization": f"Bearer {LITELLM_KEY}"},
                    json={"model": EMBEDDING_MODEL, "input": texts},
                )
                resp.raise_for_status()
                vectors = [item["embedding"] for item in resp.json()["data"]]
        except httpx.HTTPStatusError as e:
            body = (e.response.text or "")[:300]
            raise HTTPException(
                status_code=502,
                detail=f"embeddings API {e.response.status_code}: {body}",
            ) from e
        except httpx.RequestError as e:
            raise HTTPException(status_code=502, detail=f"embeddings API unreachable: {e}") from e

        if not vectors:
            return {"embedded": 0}
        dim = len(vectors[0])
        if dim != EMBEDDING_DIM:
            raise HTTPException(
                status_code=500,
                detail=f"embedding dim {dim} != EMBEDDING_DIM {EMBEDDING_DIM}; "
                f"recreate Qdrant collection `signals` with size {dim}",
            )

        # Upsert into Qdrant for semantic search
        qd = QdrantClient(url=QDRANT_URL, timeout=30, prefer_grpc=False)
        qd.upsert(
            collection_name=QDRANT_COLLECTION,
            points=[
                PointStruct(
                    id=str(rows[i]["id"]),
                    vector=vectors[i],
                    payload={"title": rows[i]["title"], "category": rows[i]["category"]},
                )
                for i in range(len(rows))
            ],
        )

        ids = [r["id"] for r in rows]
        await conn.execute(
            "UPDATE signals SET embedded_at = NOW() WHERE id = ANY($1::uuid[])", ids
        )

        # Duplicate detection via cosine similarity
        for i, row in enumerate(rows):
            results = qd.search(
                collection_name=QDRANT_COLLECTION,
                query_vector=vectors[i],
                limit=2,
                score_threshold=COSINE_DUP_THRESHOLD,
            )
            near_dups = [r for r in results if str(r.id) != str(row["id"])]
            if near_dups:
                await conn.execute(
                    "UPDATE signals SET duplicate_of = $1 WHERE id = $2 AND duplicate_of IS NULL",
                    uuid.UUID(str(near_dups[0].id)), row["id"],
                )

        # Index into Meilisearch for full-text search
        try:
            meili = meilisearch.Client(MEILI_URL, MEILI_KEY)
            docs = [
                {
                    "id": str(rows[i]["id"]),
                    "title": rows[i]["title"] or "",
                    "summary": rows[i]["summary_raw"] or "",
                    "category": rows[i]["category"] or "",
                    "source": rows[i]["source"] or "",
                    "published_at": str(rows[i]["published_at"]) if rows[i]["published_at"] else "",
                }
                for i in range(len(rows))
            ]
            meili.index("signals").add_documents(docs)
        except Exception as e:
            print(f"[embed] Meilisearch index warning: {e}")

        return {"embedded": len(rows)}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
    finally:
        await conn.close()
