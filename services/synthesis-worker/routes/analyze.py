import json
import os
import uuid
from typing import List

import asyncpg
import httpx
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
LITELLM_URL = os.environ.get("AI_GATEWAY_URL", "http://localhost:4000")
LITELLM_KEY = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
ANALYSIS_MODEL = os.environ.get("ANALYSIS_MODEL", "gpt-4o-mini")

DIMENSIONS = [
    "infrastructure", "enterprise", "coordination", "automation", "economic",
    "opportunity", "strategic", "risk", "long_term", "ecosystem",
]

ANALYSIS_SCHEMA = {
    "type": "object",
    "properties": {dim: {"type": "string", "maxLength": 500} for dim in DIMENSIONS},
    "required": DIMENSIONS,
    "additionalProperties": False,
}


class AnalyzeRequest(BaseModel):
    signal_ids: List[str] = []
    limit: int = 50


@router.post("/analyze")
async def analyze_signals(req: AnalyzeRequest):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        if req.signal_ids:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw FROM signals s
                   WHERE s.id = ANY($1::uuid[])
                     AND NOT EXISTS (
                       SELECT 1 FROM analyses a WHERE a.signal_id = s.id LIMIT 1
                     )""",
                [uuid.UUID(sid) for sid in req.signal_ids],
            )
        else:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw FROM signals s
                   WHERE NOT EXISTS (
                     SELECT 1 FROM analyses a WHERE a.signal_id = s.id LIMIT 1
                   )
                   ORDER BY s.ingested_at DESC
                   LIMIT $1""",
                req.limit,
            )

        analyzed = 0
        async with httpx.AsyncClient(timeout=120) as client:
            for row in rows:
                try:
                    resp = await client.post(
                        f"{LITELLM_URL}/v1/chat/completions",
                        headers={"Authorization": f"Bearer {LITELLM_KEY}"},
                        json={
                            "model": ANALYSIS_MODEL,
                            "messages": [
                                {
                                    "role": "system",
                                    "content": (
                                        "You are a strategic AI researcher. Analyze this signal "
                                        "across 10 dimensions. Be concise (1–2 sentences each)."
                                    ),
                                },
                                {
                                    "role": "user",
                                    "content": (
                                        f"Title: {row['title']}\n"
                                        f"Summary: {(row['summary_raw'] or '')[:2000]}"
                                    ),
                                },
                            ],
                            "tools": [
                                {
                                    "type": "function",
                                    "function": {
                                        "name": "analyze_signal",
                                        "description": "Analyze signal across 10 strategic dimensions",
                                        "parameters": ANALYSIS_SCHEMA,
                                    },
                                }
                            ],
                            "tool_choice": {
                                "type": "function",
                                "function": {"name": "analyze_signal"},
                            },
                            "temperature": 0.2,
                        },
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    args = data["choices"][0]["message"]["tool_calls"][0]["function"]["arguments"]
                    result = json.loads(args)

                    await conn.executemany(
                        """INSERT INTO analyses (signal_id, dimension, body, model)
                           VALUES ($1, $2::analysis_dimension, $3, $4)
                           ON CONFLICT (signal_id, dimension) DO UPDATE
                             SET body = EXCLUDED.body, model = EXCLUDED.model""",
                        [
                            (row["id"], dim, result.get(dim, ""), ANALYSIS_MODEL)
                            for dim in DIMENSIONS
                        ],
                    )
                    analyzed += 1
                except Exception as e:
                    print(f"[analyze] failed for signal {row['id']}: {e}")

        return {"analyzed": analyzed, "total": len(rows)}

    finally:
        await conn.close()
