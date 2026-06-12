"""POST /ecosystem/update — entity extraction; GET /ecosystem/query — graph traversal."""
import json
import os
import re
import uuid
import httpx
import asyncpg
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

router = APIRouter()

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
LITELLM_URL  = os.environ.get("AI_GATEWAY_URL", "http://litellm:4000")
LITELLM_KEY  = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
EXTRACT_MODEL = os.environ.get("DEBATE_MODEL", "gpt-4o-mini")

ENTITY_KINDS = {"Organization", "Model", "Framework", "Benchmark", "Paper"}
RELATIONS    = {"influences", "competes_with", "builds_on", "funded_by", "acquired_by", "released"}


def _normalized_entity_key(display_name: str) -> str:
    s = re.sub(r"\s+", " ", (display_name or "").strip().lower())
    return s[:512] if s else ""


class UpdateRequest(BaseModel):
    signal_ids: list[str] | None = None
    limit: int = 20


async def _extract_triples(title: str, summary: str) -> list[dict]:
    """LLM extracts (subject, predicate, object) triples from a signal."""
    prompt = (
        "Extract entity relationships from this AI signal. "
        "Return JSON: {\"triples\": [{\"subject\": str, \"subject_kind\": str, "
        "\"predicate\": str, \"object\": str, \"object_kind\": str}]}\n\n"
        f"subject_kind and object_kind must be one of: {', '.join(ENTITY_KINDS)}\n"
        f"predicate must be one of: {', '.join(RELATIONS)}\n\n"
        f"Signal: {title}\n{summary[:400]}\n\n"
        "Extract up to 4 triples. Only include high-confidence relationships."
    )
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            f"{LITELLM_URL}/v1/chat/completions",
            headers={"Authorization": f"Bearer {LITELLM_KEY}"},
            json={
                "model": EXTRACT_MODEL,
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
                "temperature": 0.1,
            },
        )
        resp.raise_for_status()
        data = resp.json()
    try:
        return json.loads(data["choices"][0]["message"]["content"]).get("triples", [])
    except Exception:
        return []


@router.post("/ecosystem/update")
async def ecosystem_update(req: UpdateRequest):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        if req.signal_ids:
            rows = await conn.fetch(
                "SELECT id, title, summary_raw FROM signals WHERE id = ANY($1::uuid[])",
                [uuid.UUID(sid) for sid in req.signal_ids],
            )
        else:
            rows = await conn.fetch(
                "SELECT id, title, summary_raw FROM signals WHERE duplicate_of IS NULL "
                "ORDER BY ingested_at DESC LIMIT $1", req.limit,
            )

        nodes_upserted = 0
        edges_upserted = 0

        for row in rows:
            sig_id = row["id"]
            triples = await _extract_triples(row["title"], row["summary_raw"] or "")

            for t in triples:
                subj = (t.get("subject") or "").strip()
                obj  = (t.get("object")  or "").strip()
                pred = (t.get("predicate") or "").strip()
                subj_kind = t.get("subject_kind", "Organization")
                obj_kind  = t.get("object_kind",  "Organization")

                if not subj or not obj or pred not in RELATIONS:
                    continue

                # Upsert subject node
                nk_s = _normalized_entity_key(subj)
                nk_o = _normalized_entity_key(obj)
                subj_id = await conn.fetchval(
                    """INSERT INTO entity_nodes (name, kind, normalized_key)
                       VALUES ($1, $2, $3)
                       ON CONFLICT (name) DO UPDATE SET kind = EXCLUDED.kind,
                         normalized_key = COALESCE(EXCLUDED.normalized_key, entity_nodes.normalized_key)
                       RETURNING id""",
                    subj, subj_kind, nk_s or subj.strip().lower(),
                )
                nodes_upserted += 1

                # Upsert object node
                obj_id = await conn.fetchval(
                    """INSERT INTO entity_nodes (name, kind, normalized_key)
                       VALUES ($1, $2, $3)
                       ON CONFLICT (name) DO UPDATE SET kind = EXCLUDED.kind,
                         normalized_key = COALESCE(EXCLUDED.normalized_key, entity_nodes.normalized_key)
                       RETURNING id""",
                    obj, obj_kind, nk_o or obj.strip().lower(),
                )
                nodes_upserted += 1

                # Upsert edge
                await conn.execute(
                    """INSERT INTO entity_edges (from_id, to_id, relation, source_signal_id)
                       VALUES ($1, $2, $3, $4)
                       ON CONFLICT (from_id, to_id, relation) DO NOTHING""",
                    subj_id, obj_id, pred, sig_id,
                )
                edges_upserted += 1

        return {"signals_processed": len(rows), "nodes_upserted": nodes_upserted, "edges_upserted": edges_upserted}
    finally:
        await conn.close()


@router.get("/ecosystem/neighbors/{entity}")
async def ecosystem_neighbors(entity: str, depth: int = Query(default=2, le=3)):
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        # Recursive CTE up to `depth` hops
        rows = await conn.fetch(
            """
            WITH RECURSIVE graph AS (
              SELECT n.id, n.name, n.kind, NULL::uuid AS from_id, NULL AS relation, 0 AS depth
              FROM entity_nodes n WHERE lower(n.name) = lower($1)

              UNION ALL

              SELECT n2.id, n2.name, n2.kind, e.from_id, e.relation, g.depth + 1
              FROM graph g
              JOIN entity_edges e ON e.from_id = g.id
              JOIN entity_nodes n2 ON n2.id = e.to_id
              WHERE g.depth < $2
            )
            SELECT DISTINCT id, name, kind, from_id, relation, depth FROM graph
            """,
            entity, depth,
        )
        nodes = [{"id": str(r["id"]), "name": r["name"], "kind": r["kind"],
                  "depth": r["depth"]} for r in rows]
        edges = [{"from": str(r["from_id"]), "relation": r["relation"],
                  "to": str(r["id"])} for r in rows if r["from_id"]]
        return {"entity": entity, "nodes": nodes, "edges": edges}
    finally:
        await conn.close()


@router.get("/ecosystem/stats")
async def ecosystem_stats():
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        nodes = await conn.fetchval("SELECT COUNT(*) FROM entity_nodes")
        edges = await conn.fetchval("SELECT COUNT(*) FROM entity_edges")
        by_kind = await conn.fetch(
            "SELECT kind, COUNT(*) as count FROM entity_nodes GROUP BY kind ORDER BY count DESC"
        )
        return {"nodes": nodes, "edges": edges,
                "by_kind": {r["kind"]: r["count"] for r in by_kind}}
    finally:
        await conn.close()
