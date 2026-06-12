"""POST /opportunity-extract — LangGraph opportunity extraction pipeline."""
import json
import os
import uuid
from datetime import datetime, timezone

import asyncpg
import httpx
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

DATABASE_URL  = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
LITELLM_URL   = os.environ.get("AI_GATEWAY_URL", "http://litellm:4000")
LITELLM_KEY   = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
QUALITY_MODEL = os.environ.get("QUALITY_MODEL", "gpt-4o")
DEBATE_MODEL  = os.environ.get("DEBATE_MODEL", "gpt-4o-mini")


class ExtractRequest(BaseModel):
    signal_ids: list[str] | None = None
    limit: int = 10
    week_iso: str | None = None


async def _llm(messages: list, model: str = DEBATE_MODEL, json_mode: bool = False) -> str:
    payload: dict = {"model": model, "messages": messages, "temperature": 0.7}
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(
            f"{LITELLM_URL}/v1/chat/completions",
            headers={"Authorization": f"Bearer {LITELLM_KEY}"},
            json=payload,
        )
        resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"]


async def _review_signals(signals: list[dict]) -> str:
    """SignalReviewAgent — identify patterns and gaps."""
    signal_text = "\n".join(
        f"[{i+1}] [{s['category']}] {s['title']}: {(s['summary'] or '')[:200]}"
        for i, s in enumerate(signals)
    )
    return await _llm([
        {"role": "system", "content": "You identify market gaps and emerging opportunities from AI signal patterns."},
        {"role": "user", "content": (
            f"Review these AI signals and identify 2-3 recurring themes or market gaps:\n\n{signal_text}\n\n"
            "For each theme: what problem is unsolved? Who needs it? What does the signal cluster suggest is missing?"
        )},
    ])


async def _analyze_gap(review: str, signals: list[dict]) -> str:
    """GapAnalysisAgent — deepen into specific gaps."""
    return await _llm([
        {"role": "system", "content": "You analyze technology gaps and market white-space for startup opportunities."},
        {"role": "user", "content": (
            f"Based on this signal review:\n{review}\n\n"
            "For the most compelling gap: who are the incumbents? What are their limitations? "
            "What technology trend makes this the right time to build?"
        )},
    ])


async def _formulate_opportunity(review: str, gap_analysis: str, signals: list[dict]) -> dict:
    """OpportunityFormulatorAgent — structure into a brief."""
    signal_ids = [s["id"] for s in signals]
    result = await _llm([
        {"role": "system", "content": "You write structured startup opportunity briefs."},
        {"role": "user", "content": (
            f"Signal review:\n{review}\n\nGap analysis:\n{gap_analysis}\n\n"
            "Write a structured opportunity brief. Return JSON:\n"
            '{"title": str, "technology": str, "market_size_estimate": str, '
            '"key_risks": [str], "comparable_companies": [str], "score": int (0-100)}'
        )},
    ], model=QUALITY_MODEL, json_mode=True)
    try:
        data = json.loads(result)
        data["source_signal_ids"] = signal_ids
        return data
    except Exception:
        return {"title": "Parse error", "technology": "", "market_size_estimate": "",
                "key_risks": [], "comparable_companies": [], "score": 0, "source_signal_ids": signal_ids}


async def _validate(brief: dict) -> dict:
    """ValidatorAgent — sanity check the brief."""
    result = await _llm([
        {"role": "system", "content": "You validate startup opportunity briefs for quality and specificity."},
        {"role": "user", "content": (
            f"Validate this opportunity brief:\n{json.dumps(brief, indent=2)}\n\n"
            "Score: is it specific? Is the market size realistic? Are risks genuine? "
            "Return JSON: {\"valid\": bool, \"score\": int, \"feedback\": str}"
        )},
    ], json_mode=True)
    try:
        return json.loads(result)
    except Exception:
        return {"valid": True, "score": brief.get("score", 50), "feedback": ""}


@router.post("/opportunity-extract")
async def opportunity_extract(req: ExtractRequest):
    conn = await asyncpg.connect(DATABASE_URL)
    week_iso = req.week_iso or datetime.now(timezone.utc).strftime("%Y-W%W")

    try:
        if req.signal_ids:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw, s.category,
                          COALESCE(ss.score, 0) as score
                   FROM signals s
                   LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
                   WHERE s.id = ANY($1::uuid[]) AND s.duplicate_of IS NULL""",
                [uuid.UUID(sid) for sid in req.signal_ids],
            )
        else:
            rows = await conn.fetch(
                """SELECT s.id, s.title, s.summary_raw, s.category,
                          COALESCE(ss.score, 0) as score
                   FROM signals s
                   LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
                   WHERE s.duplicate_of IS NULL AND s.ingested_at >= NOW() - INTERVAL '14 days'
                   ORDER BY score DESC LIMIT $1""",
                req.limit,
            )

        if not rows:
            return {"opportunities": [], "message": "No signals found"}

        signals = [
            {"id": str(r["id"]), "title": r["title"], "summary": r["summary_raw"] or "",
             "category": r["category"], "score": r["score"]}
            for r in rows
        ]

        # Pipeline: review → gap → formulate → validate
        review      = await _review_signals(signals)
        gap         = await _analyze_gap(review, signals)
        brief       = await _formulate_opportunity(review, gap, signals)
        validation  = await _validate(brief)

        final_score = validation.get("score", brief.get("score", 50))

        opp_id = str(uuid.uuid4())
        await conn.execute(
            """INSERT INTO opportunities
                 (id, title, technology, market_size_estimate, key_risks,
                  comparable_companies, source_signal_ids, week_iso, score, status)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft')""",
            uuid.UUID(opp_id),
            brief.get("title", "Untitled"),
            brief.get("technology", ""),
            brief.get("market_size_estimate", ""),
            json.dumps(brief.get("key_risks", [])),
            json.dumps(brief.get("comparable_companies", [])),
            json.dumps([s["id"] for s in signals]),
            week_iso,
            final_score,
        )

        return {
            "opportunity_id": opp_id,
            "title":          brief.get("title"),
            "technology":     brief.get("technology"),
            "score":          final_score,
            "week_iso":       week_iso,
            "validation":     validation,
        }
    finally:
        await conn.close()


@router.get("/opportunity-extract/list")
async def opportunity_list(limit: int = 20):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        rows = await conn.fetch(
            "SELECT * FROM opportunities ORDER BY score DESC, created_at DESC LIMIT $1", limit
        )
        return [
            {
                "id":                   str(r["id"]),
                "title":                r["title"],
                "technology":           r["technology"],
                "market_size_estimate": r["market_size_estimate"],
                "key_risks":            r["key_risks"],
                "comparable_companies": r["comparable_companies"],
                "week_iso":             r["week_iso"],
                "score":                r["score"],
                "status":               r["status"],
                "created_at":           r["created_at"].isoformat(),
            }
            for r in rows
        ]
    finally:
        await conn.close()
