import json
import os
import uuid
from datetime import date

import asyncpg
import httpx
from fastapi import APIRouter

router = APIRouter()

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
LITELLM_URL = os.environ.get("AI_GATEWAY_URL", "http://localhost:4000")
LITELLM_KEY = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
CLUSTER_MODEL = os.environ.get("CLUSTER_MODEL", "gpt-4o-mini")
MIN_SIGNALS = 20

CLUSTER_SCHEMA = {
    "type": "object",
    "properties": {
        "clusters": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "label":       {"type": "string", "maxLength": 80},
                    "description": {"type": "string", "maxLength": 300},
                    "signal_ids":  {"type": "array", "items": {"type": "string"}},
                },
                "required": ["label", "description", "signal_ids"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["clusters"],
    "additionalProperties": False,
}


def current_week_iso() -> str:
    iso = date.today().isocalendar()
    return f"{iso[0]}-W{iso[1]:02d}"


@router.post("/cluster")
async def cluster_signals():
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        rows = await conn.fetch(
            """SELECT id, title FROM signals
               WHERE duplicate_of IS NULL
               ORDER BY ingested_at DESC
               LIMIT 200"""
        )
        if len(rows) < MIN_SIGNALS:
            return {
                "skipped": True,
                "reason": f"Only {len(rows)} signals, need ≥ {MIN_SIGNALS}",
            }

        signal_map = {str(r["id"]): r["title"] for r in rows}
        numbered = "\n".join(
            f'{sid}: {title}' for sid, title in signal_map.items()
        )

        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(
                f"{LITELLM_URL}/v1/chat/completions",
                headers={"Authorization": f"Bearer {LITELLM_KEY}"},
                json={
                    "model": CLUSTER_MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "You are a research analyst clustering AI/ML signals into themes. "
                                "Group the signals into 5–12 meaningful clusters. "
                                "Each cluster needs a short punchy label (3–6 words) and a 1-sentence description. "
                                "Every signal ID must appear in exactly one cluster. "
                                "Prefer specificity over broad categories."
                            ),
                        },
                        {
                            "role": "user",
                            "content": f"Cluster these signals:\n\n{numbered}",
                        },
                    ],
                    "tools": [
                        {
                            "type": "function",
                            "function": {
                                "name": "submit_clusters",
                                "description": "Submit the clustering result",
                                "parameters": CLUSTER_SCHEMA,
                            },
                        }
                    ],
                    "tool_choice": {"type": "function", "function": {"name": "submit_clusters"}},
                    "temperature": 0.3,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            args = data["choices"][0]["message"]["tool_calls"][0]["function"]["arguments"]
            result = json.loads(args)

        week_iso = current_week_iso()
        clusters_written = 0

        for cluster in result.get("clusters", []):
            label = cluster["label"]
            description = cluster.get("description", "")
            member_ids = [sid for sid in cluster.get("signal_ids", []) if sid in signal_map]
            count = len(member_ids)
            if count == 0:
                continue

            prev_row = await conn.fetchrow(
                """SELECT signal_count FROM clusters
                   WHERE label = $1 AND week_iso != $2
                   ORDER BY week_iso DESC LIMIT 1""",
                label, week_iso,
            )
            prev_count = prev_row["signal_count"] if prev_row else 0
            velocity = round(((count - prev_count) / max(prev_count, 1)) * 100)
            momentum = "rising" if velocity > 10 else "fading" if velocity < -10 else "stable"

            cluster_row = await conn.fetchrow(
                """INSERT INTO clusters
                     (label, week_iso, momentum, velocity_pct, signal_count, prev_count, description)
                   VALUES ($1, $2, $3::cluster_momentum, $4, $5, $6, $7)
                   ON CONFLICT (label, week_iso) DO UPDATE SET
                     momentum    = EXCLUDED.momentum,
                     velocity_pct = EXCLUDED.velocity_pct,
                     signal_count = EXCLUDED.signal_count,
                     prev_count  = EXCLUDED.prev_count,
                     description = EXCLUDED.description
                   RETURNING id""",
                label, week_iso, momentum, velocity, count, prev_count, description,
            )
            cluster_id = cluster_row["id"]

            if member_ids:
                await conn.executemany(
                    """INSERT INTO cluster_signals (cluster_id, signal_id)
                       VALUES ($1, $2) ON CONFLICT DO NOTHING""",
                    [(cluster_id, uuid.UUID(sid)) for sid in member_ids],
                )
            clusters_written += 1

        return {"clusters": clusters_written, "week": week_iso, "signals_clustered": len(rows)}

    finally:
        await conn.close()
