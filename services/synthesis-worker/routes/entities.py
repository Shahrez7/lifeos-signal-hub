"""Market entity linkage: POST /entities/assign, POST /entities/rollup."""
from __future__ import annotations

import json
import os
import re
import uuid as uuid_pkg
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any

import asyncpg
import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
LITELLM_URL = os.environ.get("AI_GATEWAY_URL", "http://litellm:4000")
LITELLM_KEY = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
ENTITY_ASSIGN_MODEL = os.environ.get("ENTITY_ASSIGN_MODEL", os.environ.get("CLUSTER_MODEL", "gpt-4o-mini"))
ENTITY_ROLLUP_MODEL = os.environ.get("ENTITY_ROLLUP_MODEL", ENTITY_ASSIGN_MODEL)

ENTITY_KINDS = (
    "Company",
    "Product",
    "Organization",
    "Model",
    "Framework",
    "Benchmark",
    "Paper",
)
MEMBERSHIP_ROLES = frozenset({"primary_organization", "product", "mentions", "developer"})


def normalized_key(display_name: str) -> str:
    s = re.sub(r"\s+", " ", (display_name or "").strip().lower())
    return s[:512] if s else ""


def week_iso_from_date(d: date) -> str:
    iso = d.isocalendar()
    return f"{iso[0]}-W{iso[1]:02d}"


def current_week_iso() -> str:
    return week_iso_from_date(datetime.now(timezone.utc).date())


async def assignment_enabled(conn: asyncpg.Connection) -> bool:
    row = await conn.fetchrow(
        "SELECT value FROM system_config WHERE key = 'entity_assignment_enabled'"
    )
    if row is None:
        return True
    return (row["value"] or "").lower() in ("true", "1", "yes")


class AssignRequest(BaseModel):
    signal_ids: list[str] | None = None
    limit: int = Field(default=20, ge=1, le=80)
    run_rollup: bool = True


class RollupRequest(BaseModel):
    entity_ids: list[str] | None = None
    week_iso: str | None = None
    refresh_stats_weeks: int = Field(default=52, ge=1, le=104)
    generate_summaries: bool = True


async def _fetch_candidates(conn: asyncpg.Connection, title: str, summary: str) -> list[dict[str, Any]]:
    blob = f"{title} {(summary or '')}"[:480]
    tokens = {m.group(0).lower() for m in re.finditer(r"[A-Za-z][A-Za-z0-9\-.]{2,}", blob)}
    if not tokens:
        tokens.add("research")
    seen: dict[str, dict[str, Any]] = {}
    for tok in sorted(tokens, key=len, reverse=True)[:14]:
        pat = f"%{tok}%"
        rows = await conn.fetch(
            """SELECT id::text, name, kind, normalized_key FROM entity_nodes
               WHERE normalized_key ILIKE $1 OR name ILIKE $1 LIMIT 14""",
            pat,
        )
        for r in rows:
            sid = str(r["id"])
            if sid not in seen:
                seen[sid] = {"id": sid, "name": r["name"], "kind": r["kind"]}
    if len(seen) < 12:
        more = await conn.fetch(
            "SELECT id::text, name, kind FROM entity_nodes ORDER BY created_at DESC LIMIT 18"
        )
        for r in more:
            sid = str(r["id"])
            if sid not in seen:
                seen[sid] = {"id": sid, "name": r["name"], "kind": r["kind"]}
    out = list(seen.values())
    return out[:30]


async def _llm_assign(
    *,
    candidates: list[dict[str, Any]],
    title: str,
    summary: str,
) -> list[dict[str, Any]]:
    cand_lines = [
        f"- id={c['id']} | name={c['name']} | kind={c['kind']}" for c in candidates[:28]
    ]
    prompt = (
        "Link this AI/ML intelligence signal to market entities (companies, products, models, frameworks).\n"
        "Prefer reusing candidates by exact ID when meaning matches.\n\n"
        f"Kinds when creating NEW entities must be one of: {', '.join(ENTITY_KINDS)}\n"
        "Roles must be one of: primary_organization, product, mentions, developer\n\n"
        "Return JSON {\"assignments\":[{\"reuse_entity_id\": string|null,"
        '\"create\":{\"display_name\":string|null,\"kind\":string|null,\"aliases\":string[]} | null},'
        " \"role\": string, \"confidence\": number}]}.\n"
        "- At most one of reuse_entity_id and create non-null.\n"
        "- reuse_entity_id must exactly match one of the candidate IDs or be null.\n"
        '- If nothing applies, \"assignments\" may be []. '
        "- Max 6 assignments.\n\n"
        f"Candidates (copy id exactly when reusing):\n{chr(10).join(cand_lines) or '(none)'}\n\n"
        f"Signal title:\n{title}\n\n"
        f"Signal summary:\n{(summary or '')[:1800]}\n"
    )
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(
            f"{LITELLM_URL}/v1/chat/completions",
            headers={"Authorization": f"Bearer {LITELLM_KEY}"},
            json={
                "model": ENTITY_ASSIGN_MODEL,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
                "response_format": {"type": "json_object"},
            },
        )
        resp.raise_for_status()
        data = resp.json()
    raw = data["choices"][0]["message"]["content"]
    try:
        obj = json.loads(raw)
        return obj.get("assignments") if isinstance(obj, dict) else []
    except Exception:
        try:
            return json.loads(raw).get("assignments", [])
        except Exception:
            return []


async def _resolve_entity_id(
    conn: asyncpg.Connection,
    item: dict[str, Any],
    candidate_ids: set[str],
) -> uuid_pkg.UUID | None:
    reuse_raw = item.get("reuse_entity_id")
    reuse = str(reuse_raw).strip() if reuse_raw else ""
    create_blk = item.get("create")

    if reuse and reuse in candidate_ids:
        row = await conn.fetchrow(
            "SELECT id FROM entity_nodes WHERE id::text = $1", reuse
        )
        if row:
            return row["id"]

    if create_blk and isinstance(create_blk, dict):
        display = (create_blk.get("display_name") or "").strip()
        kind = (create_blk.get("kind") or "Company").strip()
        aliases = [
            normalized_key(str(a))
            for a in (create_blk.get("aliases") or [])
            if str(a).strip()
        ]
        if not display or kind not in ENTITY_KINDS:
            return None

        nk = normalized_key(display)
        if not nk:
            return None

        existed = await conn.fetchrow(
            "SELECT id FROM entity_nodes WHERE normalized_key = $1", nk
        )
        if existed:
            entity_id = existed["id"]
        else:
            try:
                row = await conn.fetchrow(
                    """INSERT INTO entity_nodes (name, kind, normalized_key)
                       VALUES ($1, $2, $3) RETURNING id""",
                    display[:500],
                    kind,
                    nk,
                )
                entity_id = row["id"]
            except asyncpg.UniqueViolationError:
                row = await conn.fetchrow(
                    "SELECT id FROM entity_nodes WHERE normalized_key = $1", nk
                )
                if not row:
                    return None
                entity_id = row["id"]

        for alias in [*aliases, nk]:
            if not alias:
                continue
            try:
                await conn.execute(
                    """INSERT INTO entity_aliases (entity_id, alias_normalized)
                       VALUES ($1, $2) ON CONFLICT (alias_normalized) DO NOTHING""",
                    entity_id,
                    alias[:500],
                )
            except Exception:
                continue
        return entity_id

    return None

async def _apply_assignments_for_signal(
    conn: asyncpg.Connection,
    signal_row: dict[str, Any],
    assignments: list[dict[str, Any]],
    candidates: list[dict[str, Any]],
) -> list[uuid_pkg.UUID]:
    candidate_ids = {str(c["id"]) for c in candidates}
    touched: list[uuid_pkg.UUID] = []
    sid = signal_row["id"]

    role_default = "mentions"

    for item in assignments:
        role_raw = item.get("role") or role_default
        role = role_raw if role_raw in MEMBERSHIP_ROLES else role_default
        conf = item.get("confidence") if isinstance(item.get("confidence"), (int, float)) else None
        entity_id = await _resolve_entity_id(conn, item, candidate_ids)
        if entity_id is None:
            continue
        await conn.execute(
            """INSERT INTO signal_entity_memberships (signal_id, entity_id, role, confidence)
                VALUES ($1, $2, $3, $4)
               ON CONFLICT (signal_id, entity_id, role) DO NOTHING""",
            sid,
            entity_id,
            role,
            conf,
        )
        touched.append(entity_id)

    await conn.execute(
        "UPDATE signals SET entity_assigned_at = NOW() WHERE id = $1", sid
    )
    return touched


async def _rollup_entity_simple(
    conn: asyncpg.Connection,
    *,
    entity_id: uuid_pkg.UUID,
    horizon_weeks: int,
    week_iso_focus: str,
    generate_summaries: bool,
) -> None:
    interval = timedelta(weeks=horizon_weeks)
    rows = await conn.fetch(
        """SELECT s.id, s.title, s.ingested_at, ss.score
           FROM signal_entity_memberships sem
           JOIN signals s ON s.id = sem.signal_id
           LEFT JOIN signal_scores ss ON ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
           WHERE sem.entity_id = $1 AND s.duplicate_of IS NULL
           AND s.ingested_at >= NOW() - $2::interval""",
        entity_id,
        interval,
    )

    agg_signals: defaultdict[str, set[Any]] = defaultdict(set)
    agg_scores: defaultdict[str, dict[Any, int]] = defaultdict(dict)
    titles_this_week: list[str] = []
    fy, fw = _parse_week_iso(week_iso_focus)

    for r in rows:
        d = r["ingested_at"]
        sig_id = r["id"]
        if hasattr(d, "tzinfo") and d.tzinfo is not None:
            ddt = d.astimezone(timezone.utc).date()
        elif isinstance(d, datetime):
            ddt = d.date()
        elif hasattr(d, "date"):
            ddt = d.date()
        else:
            continue
        wk = week_iso_from_date(ddt)
        agg_signals[wk].add(sig_id)
        if r["score"] is not None:
            agg_scores[wk][sig_id] = int(r["score"])
        y, ww = _date_iso_parts(ddt)
        if y == fy and ww == fw:
            titles_this_week.append(str(r["title"])[:280])

    for wk in sorted(agg_signals.keys()):
        cnt = len(agg_signals[wk])
        avg_vals = list((agg_scores.get(wk) or {}).values())
        avg = round(sum(avg_vals) / len(avg_vals), 2) if avg_vals else None
        await conn.execute(
            """INSERT INTO entity_week_stats (entity_id, week_iso, signal_count, avg_score, updated_at)
               VALUES ($1, $2, $3, $4, NOW())
               ON CONFLICT (entity_id, week_iso) DO UPDATE SET
                 signal_count = EXCLUDED.signal_count,
                 avg_score = COALESCE(EXCLUDED.avg_score, entity_week_stats.avg_score),
                 updated_at = NOW()""",
            entity_id,
            wk,
            cnt,
            avg,
        )

    if not generate_summaries or not titles_this_week:
        return

    en = await conn.fetchrow(
        "SELECT name, kind FROM entity_nodes WHERE id = $1", entity_id
    )
    if not en:
        return

    bullets = "\n".join(f"- {t}" for t in titles_this_week[:40])
    prompt = (
        f"Write a concise market-intelligence rollup for `{en['name']}` ({en['kind']}) covering ISO week `{week_iso_focus}`.\n"
        "Audience: ops & founders. Markdown: 3–8 bullet points plus a single short headline line at top.\n"
        "No hype, ground only in headlines below.\n\n"
        "Headlines observed:\n" + bullets
    )

    async with httpx.AsyncClient(timeout=90) as client:
        resp = await client.post(
            f"{LITELLM_URL}/v1/chat/completions",
            headers={"Authorization": f"Bearer {LITELLM_KEY}"},
            json={
                "model": ENTITY_ROLLUP_MODEL,
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.35,
            },
        )
        resp.raise_for_status()
        data = resp.json()
    md = (
        data.get("choices", [{}])[0]
        .get("message", {})
        .get("content", "")
        .strip()
    )[:12000]

    await conn.execute(
        """INSERT INTO entity_rollups (entity_id, week_iso, summary_md, model, signal_count_snapshotted, generated_at)
           VALUES ($1, $2, $3, $4, $5, NOW())
           ON CONFLICT (entity_id, week_iso) DO UPDATE SET
             summary_md = EXCLUDED.summary_md,
             model = EXCLUDED.model,
             signal_count_snapshotted = EXCLUDED.signal_count_snapshotted,
             generated_at = NOW()""",
        entity_id,
        week_iso_focus,
        md or "*No narrative generated.*",
        ENTITY_ROLLUP_MODEL,
        len(titles_this_week),
    )


def _parse_week_iso(wk: str) -> tuple[int, int]:
    try:
        y_s, ww_s = wk.split("-W")
        return int(y_s), int(ww_s)
    except ValueError:
        iso = datetime.now(timezone.utc).date().isocalendar()
        return int(iso[0]), int(iso[1])


def _date_iso_parts(d: date) -> tuple[int, int]:
    iso = d.isocalendar()
    return int(iso[0]), int(iso[1])


@router.post("/entities/assign")
async def entities_assign(req: AssignRequest):
    conn = await asyncpg.connect(DATABASE_URL)
    touched_all: list[str] = []
    try:
        if not await assignment_enabled(conn):
            return {"skipped": True, "reason": "entity_assignment_disabled", "signals_processed": 0}

        if req.signal_ids:
            rows = await conn.fetch(
                """SELECT id, title, summary_raw FROM signals WHERE id = ANY($1::uuid[])
                   AND duplicate_of IS NULL ORDER BY ingested_at ASC""",
                [uuid_pkg.UUID(x) for x in req.signal_ids],
            )
        else:
            rows = await conn.fetch(
                """SELECT id, title, summary_raw FROM signals
                   WHERE duplicate_of IS NULL AND entity_assigned_at IS NULL
                   ORDER BY ingested_at ASC LIMIT $1""",
                req.limit,
            )

        signals_processed = 0
        for row in rows:
            candidates = await _fetch_candidates(
                conn, row["title"], row["summary_raw"] or ""
            )
            assigns = await _llm_assign(
                candidates=candidates,
                title=row["title"],
                summary=row["summary_raw"] or "",
            )
            assigns = assigns if isinstance(assigns, list) else []
            touched = await _apply_assignments_for_signal(conn, dict(row), assigns, candidates)
            for eid in touched:
                touched_all.append(str(eid))
            signals_processed += 1

        unique_entities = sorted(set(touched_all))
        rollup_payload: dict[str, Any] = {"skipped": True}
        if req.run_rollup and unique_entities:
            wk = current_week_iso()
            for sid_s in unique_entities:
                await _rollup_entity_simple(
                    conn,
                    entity_id=uuid_pkg.UUID(sid_s),
                    horizon_weeks=52,
                    week_iso_focus=wk,
                    generate_summaries=True,
                )
            rollup_payload = {
                "week_iso": wk,
                "entities_rollups_generated": len(unique_entities),
            }
        elif req.run_rollup and not unique_entities and signals_processed:
            rollup_payload = {"note": "no entity links created — skipping rollup"}

        return {
            "signals_processed": signals_processed,
            "touched_entity_ids": unique_entities,
            "rollup": rollup_payload,
        }
    finally:
        await conn.close()


@router.post("/entities/rollup")
async def entities_rollup(req: RollupRequest):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        wk = req.week_iso or current_week_iso()
        horizon = req.refresh_stats_weeks

        if req.entity_ids:
            ids = [uuid_pkg.UUID(x) for x in req.entity_ids]
        else:
            rows = await conn.fetch(
                """SELECT DISTINCT sem.entity_id FROM signal_entity_memberships sem LIMIT 600"""
            )
            ids = [r["entity_id"] for r in rows]

        processed = 0
        for eid in ids:
            await _rollup_entity_simple(
                conn,
                entity_id=eid,
                horizon_weeks=horizon,
                week_iso_focus=wk,
                generate_summaries=req.generate_summaries,
            )
            processed += 1
        return {"week_iso": wk, "entities_processed": processed, "summaries": req.generate_summaries}
    finally:
        await conn.close()
