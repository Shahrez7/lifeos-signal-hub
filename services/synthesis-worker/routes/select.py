"""POST /select — canonical weekly signal selection.

Three-stage algorithm:
  1. Global ranking by composite score (top 50 from last 14 days)
  2. Category quotas + cosine similarity deduplication via Qdrant
  3. Tag signals for newsletter / posts / research and write to weekly_signal_selections
"""
import os
import uuid
from datetime import datetime, timezone
from typing import Optional

import asyncpg
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
QDRANT_URL   = os.environ.get("QDRANT_URL", "http://localhost:6333")
COLLECTION   = os.environ.get("QDRANT_COLLECTION", "signals")

TOTAL_SIGNALS = int(os.environ.get("WEEKLY_SIGNALS_COUNT", "15"))
MAX_OVERLAP   = 0.82

CATEGORY_QUOTAS = {
    "Infrastructure": 3,
    "Agents":         3,
    "LLMs":           2,
    "OSS":            2,
    "Enterprise":     2,
    "Uncategorized":  1,
}


class SelectRequest(BaseModel):
    week_iso: Optional[str] = None
    force:    bool = False


@router.post("/select")
async def run_selection(req: SelectRequest):
    week_iso = req.week_iso or datetime.now(timezone.utc).strftime("%G-W%V")
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        if not req.force:
            existing = await conn.fetchval(
                "SELECT COUNT(*) FROM weekly_signal_selections WHERE week_iso = $1", week_iso,
            )
            if existing:
                return {"week_iso": week_iso, "selected": int(existing), "status": "already_exists"}

        # Stage 1: top 50 by score from the last 14 days
        rows = await conn.fetch(
            """SELECT s.id::text, s.title, s.category, COALESCE(ss.score, 0) AS score
               FROM signals s
               LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
               WHERE s.duplicate_of IS NULL
                 AND s.ingested_at >= NOW() - INTERVAL '14 days'
               ORDER BY score DESC, s.ingested_at DESC
               LIMIT 50""",
        )
        if not rows:
            return {"week_iso": week_iso, "selected": 0, "status": "no_signals"}

        candidates = [
            {"id": r["id"], "title": r["title"],
             "category": r["category"] or "Uncategorized", "score": r["score"]}
            for r in rows
        ]

        # Stage 2a: category quotas
        selected: list[dict] = []
        cat_counts: dict[str, int] = {}
        for sig in candidates:
            cat   = sig["category"]
            quota = CATEGORY_QUOTAS.get(cat, 1)
            if cat_counts.get(cat, 0) < quota and len(selected) < TOTAL_SIGNALS:
                selected.append(sig)
                cat_counts[cat] = cat_counts.get(cat, 0) + 1
        # Fill remaining slots ignoring quotas
        if len(selected) < TOTAL_SIGNALS:
            sel_ids = {s["id"] for s in selected}
            for sig in candidates:
                if sig["id"] not in sel_ids and len(selected) < TOTAL_SIGNALS:
                    selected.append(sig)

        # Stage 2b: cosine deduplication via Qdrant (best-effort)
        try:
            from qdrant_client import QdrantClient
            import numpy as np
            qd     = QdrantClient(url=QDRANT_URL)
            points = qd.retrieve(
                collection_name=COLLECTION,
                ids=[s["id"] for s in selected],
                with_vectors=True,
            )
            id_to_vec = {str(p.id): p.vector for p in points if p.vector is not None}
            if len(id_to_vec) >= 2:
                ids_v = list(id_to_vec.keys())
                vecs  = np.array(list(id_to_vec.values()), dtype=np.float32)
                vecs /= np.linalg.norm(vecs, axis=1, keepdims=True) + 1e-8
                sims  = vecs @ vecs.T
                drop: set[str] = set()
                for i in range(len(ids_v)):
                    for j in range(i + 1, len(ids_v)):
                        if sims[i, j] > MAX_OVERLAP and ids_v[j] not in drop:
                            si = next((s for s in selected if s["id"] == ids_v[i]), None)
                            sj = next((s for s in selected if s["id"] == ids_v[j]), None)
                            if si and sj:
                                drop.add(ids_v[j] if si["score"] >= sj["score"] else ids_v[i])
                selected = [s for s in selected if s["id"] not in drop]
        except Exception:
            pass

        # Stage 3: rank and tag
        selected.sort(key=lambda s: -s["score"])
        cat_rank_tracker: dict[str, int] = {}
        for rank, sig in enumerate(selected):
            tags: list[str] = []
            if rank < 15: tags.append("newsletter")
            if rank < 7:  tags.append("posts")
            if rank < 5:  tags.append("research")
            cat = sig["category"]
            cat_rank_tracker[cat] = cat_rank_tracker.get(cat, 0) + 1
            sig["rank"]     = rank + 1
            sig["cat_rank"] = cat_rank_tracker[cat]
            sig["tags"]     = tags

        if req.force:
            await conn.execute(
                "DELETE FROM weekly_signal_selections WHERE week_iso = $1", week_iso
            )

        inserted = 0
        for sig in selected:
            await conn.execute(
                """INSERT INTO weekly_signal_selections
                     (week_iso, signal_id, global_rank, category_rank, selected_for, diversity_group)
                   VALUES ($1, $2, $3, $4, $5, $6)
                   ON CONFLICT (week_iso, signal_id) DO NOTHING""",
                week_iso,
                uuid.UUID(sig["id"]),
                sig["rank"],
                sig["cat_rank"],
                sig["tags"],
                sig["category"],
            )
            inserted += 1

        return {"week_iso": week_iso, "selected": inserted, "status": "ok"}
    finally:
        await conn.close()


@router.get("/select/{week_iso}")
async def get_selection(week_iso: str):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        rows = await conn.fetch(
            """SELECT wss.signal_id::text, wss.global_rank, wss.selected_for, wss.diversity_group,
                      s.title, s.category, COALESCE(ss.score, 0) AS score
               FROM weekly_signal_selections wss
               JOIN signals s ON s.id = wss.signal_id
               LEFT JOIN signal_scores ss ON ss.signal_id = wss.signal_id AND ss.scorer = 'lifeos-v1'
               WHERE wss.week_iso = $1
               ORDER BY wss.global_rank ASC""",
            week_iso,
        )
        return [
            {
                "signal_id":       r["signal_id"],
                "title":           r["title"],
                "category":        r["category"],
                "score":           r["score"],
                "global_rank":     r["global_rank"],
                "selected_for":    list(r["selected_for"] or []),
                "diversity_group": r["diversity_group"],
            }
            for r in rows
        ]
    finally:
        await conn.close()
