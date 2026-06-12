"""POST /debate — run debate loop on existing or ad-hoc content."""
import json
import os
import uuid
import time
from typing import Optional

import asyncpg
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from agents.debate_graph import run_debate

router = APIRouter()

DATABASE_URL   = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
DEBATE_ENABLED = os.environ.get("DEBATE_ENABLED", "true").lower() == "true"


class DebateRequest(BaseModel):
    content_id:     Optional[str] = None   # existing content item
    content_type:   Optional[str] = None   # required if body provided directly
    body:           Optional[str] = None   # ad-hoc body (no DB lookup)
    debate_enabled: Optional[bool] = None  # override env default


class ArchitectureDebateRequest(BaseModel):
    proposal: str       # ADR-format architectural proposal
    context:  str = ""  # additional context


@router.post("/debate")
async def debate_content(req: DebateRequest):
    enabled = req.debate_enabled if req.debate_enabled is not None else DEBATE_ENABLED
    if not enabled:
        raise HTTPException(status_code=422, detail="Debate is disabled")

    conn = await asyncpg.connect(DATABASE_URL)
    run_id = str(uuid.uuid4())
    t0 = time.time()

    try:
        # Resolve content
        if req.content_id:
            row = await conn.fetchrow(
                "SELECT id, type, body_md FROM content_items WHERE id = $1",
                uuid.UUID(req.content_id),
            )
            if not row:
                raise HTTPException(status_code=404, detail="Content item not found")
            content_id   = str(row["id"])
            content_type = row["type"]
            body         = row["body_md"] or ""

            # Fetch associated signals
            sig_rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw, s.url, s.category,
                          COALESCE(ss.score, 0) as score
                   FROM content_sources cs
                   JOIN signals s ON s.id = cs.signal_id
                   LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
                   WHERE cs.content_id = $1""",
                uuid.UUID(req.content_id),
            )
            signals = [
                {"id": str(r["id"]), "title": r["title"], "summary": r["summary_raw"] or "",
                 "url": r["url"] or "", "category": r["category"], "score": r["score"]}
                for r in sig_rows
            ]
        elif req.body and req.content_type:
            content_id   = str(uuid.uuid4())
            content_type = req.content_type
            body         = req.body
            signals      = []
        else:
            raise HTTPException(status_code=400, detail="Provide either content_id or body+content_type")

        # Log start
        await conn.execute(
            """INSERT INTO agent_runs (id, workflow, step, status, input, created_at)
               VALUES ($1, 'debate', $2, 'running', $3, NOW())""",
            uuid.UUID(run_id), content_type,
            json.dumps({"content_id": content_id, "content_type": content_type}),
        )

        result = await run_debate(content_id, body, content_type, signals)

        latency_ms = int((time.time() - t0) * 1000)

        # Update content item if we have one
        if req.content_id and result.get("final_body"):
            debate_meta = json.dumps({
                "debate_score": result["score"],
                "debate_subscores": result.get("subscores", {}),
                "debate_rounds": result.get("rounds", 1),
                "debate_cost_usd": result.get("cost_usd", 0.0),
            })
            await conn.execute(
                """UPDATE content_items
                   SET body_md = $1,
                       meta = meta || $2::jsonb,
                       updated_at = NOW()
                   WHERE id = $3""",
                result["final_body"],
                debate_meta,
                uuid.UUID(req.content_id),
            )

        # Log completion — one row per agent step
        transcript = result.get("transcript", [])
        parent_id  = uuid.UUID(run_id)
        for step in transcript:
            await conn.execute(
                """INSERT INTO agent_runs (workflow, step, status, parent_run_id, output, created_at)
                   VALUES ('debate', $1, 'success', $2, $3, NOW())""",
                step.get("agent", "unknown"),
                parent_id,
                json.dumps({"round": step.get("round"), "output": step.get("output")}),
            )

        await conn.execute(
            """UPDATE agent_runs
               SET status='success', output=$1, latency_ms=$2, cost_usd=$3
               WHERE id=$4""",
            json.dumps({"score": result["score"], "rounds": result.get("rounds", 1)}),
            latency_ms,
            str(result.get("cost_usd", 0.0)),
            uuid.UUID(run_id),
        )

        # Auto-promote if score >= 90
        if req.content_id and result.get("score", 0) >= 90:
            await conn.execute(
                "UPDATE content_items SET featured = true WHERE id = $1",
                uuid.UUID(req.content_id),
            )

        return {
            "content_id":  content_id,
            "score":       result["score"],
            "subscores":   result.get("subscores", {}),
            "rounds":      result.get("rounds", 1),
            "cost_usd":    result.get("cost_usd", 0.0),
            "transcript":  transcript,
            "final_body":  result.get("final_body", body),
        }

    except HTTPException:
        raise
    except Exception as e:
        await conn.execute(
            "UPDATE agent_runs SET status='failed', error=$1 WHERE id=$2",
            str(e), uuid.UUID(run_id),
        )
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        await conn.close()


@router.post("/debate/architecture")
async def debate_architecture(req: ArchitectureDebateRequest):
    """Evaluate an architectural proposal in ADR format."""
    result = await run_debate(
        content_id   = str(uuid.uuid4()),
        body         = f"# Architectural Proposal\n\n{req.proposal}\n\n## Context\n{req.context}",
        content_type = "research_article",
        signals      = [],
    )
    return {
        "score":      result["score"],
        "final_body": result.get("final_body", ""),
        "transcript": result.get("transcript", []),
    }
