"""
Historical backfill script — ingests up to 18 months of AI signals from arXiv, HackerNews,
and OpenAlex, then scores via LiteLLM, embeds, assigns entities, clusters, and backfills
cluster_history + trend predictions.

Designed to run directly on the VPS (or locally with DB access):
  python3 scripts/historical_backfill.py
  python3 scripts/historical_backfill.py --dry-run
  python3 scripts/historical_backfill.py --weeks 4 --skip-score

Reads DATABASE_URL, AI_GATEWAY_URL, LITELLM_API_KEY, SYNTHESIS_WORKER_URL from .env
(looked up relative to this script's directory: ../. then ../apps/web/.env.local).
"""
import argparse
import asyncio
import hashlib
import html
import json
import logging
import os
import re
import sys
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

import asyncpg
import httpx

# ─── Env loading ───────────────────────────────────────────────────────────────

def _load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        eq = line.find("=")
        if eq == -1:
            continue
        key = line[:eq].strip()
        val = line[eq + 1:].strip()
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        if key and key not in os.environ:
            os.environ[key] = val

_root = Path(__file__).resolve().parent.parent
_load_dotenv(_root / ".env")
_load_dotenv(_root / "apps" / "web" / ".env.local")

# ─── Config ────────────────────────────────────────────────────────────────────

DATABASE_URL    = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
SYNTHESIS_URL   = os.environ.get("SYNTHESIS_WORKER_URL", "http://localhost:8001").rstrip("/")
LITELLM_URL     = os.environ.get("AI_GATEWAY_URL", "http://localhost:4000").rstrip("/")
LITELLM_KEY     = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
SCORE_MODEL     = "gpt-4o-mini"

WEEKS_BACK      = 80          # ~18 months
WINDOW_DAYS     = 14          # fetch in 2-week windows
ARXIV_MAX       = 150         # papers per window
HN_MAX          = 100         # stories per window
OPENALEX_MAX    = 100         # papers per window
ARXIV_DELAY     = 3.0         # arXiv rate-limit: 1 req / 3 sec
HN_DELAY        = 0.5
OPENALEX_DELAY  = 0.5
SCORE_CONCURRENCY = 20

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("backfill")

# ─── Helpers ───────────────────────────────────────────────────────────────────

def clean_text(s: str, max_len: int = 0) -> str:
    """Decode HTML entities, strip tags, collapse whitespace."""
    for _ in range(2):
        s = (s
             .replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
             .replace("&quot;", '"').replace("&#39;", "'").replace("&apos;", "'")
             .replace("&nbsp;", " "))
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:max_len] if max_len > 0 else s


def content_hash(title: str, url_or_eid: Optional[str]) -> str:
    """
    Must match hash.server.ts contentHash():
      normalize each part (trim + lower + collapse whitespace), join with |, sha256.
    """
    def normalize(p: str) -> str:
        return re.sub(r"\s+", " ", p.strip().lower())

    parts = [normalize(title)]
    if url_or_eid:
        parts.append(normalize(url_or_eid))
    return hashlib.sha256("|".join(parts).encode()).hexdigest()


def infer_category(text: str) -> str:
    t = text.lower()
    if re.search(
        r"(agent|autogen|crewai|langgraph|tool[- ]use|browser[- ]use"
        r"|multi[- ]agent|reinforcement[- ]learn|policy gradient|reward model"
        r"|autonomous system|robotic|planning|decision[- ]mak)",
        t,
    ):
        return "Agents"
    if re.search(
        r"(vllm|inference|serving|gpu|cluster|kv[- ]cache|throughput|tensorrt|cuda"
        r"|federated[- ]learn|federation|edge[- ]comput|distributed training"
        r"|quantiz|prun|hardware accelerat|neural architecture search|nas\b"
        r"|point cloud|lidar|3d network|network slicing|bandwidth|latency optim"
        r"|efficient|scalab|parallelism|pipeline|compute|accelerat)",
        t,
    ):
        return "Infrastructure"
    if re.search(
        r"(enterprise|databricks|snowflake|salesforce|adoption|deployment|production"
        r"|healthcare|medical|clinical|hospital|industry|manufacturing|supply chain"
        r"|compliance|regulation|governance|audit|risk management)",
        t,
    ):
        return "Enterprise"
    if re.search(
        r"(open[- ]source|apache|mit licens|github|repo"
        r"|open.weight|hugging.face|community|contributor|fork|pull request)",
        t,
    ):
        return "OSS"
    if re.search(
        r"(llm|gpt|claude|gemini|mistral|llama|moe|transformer|attention"
        r"|language model|large model|nlp|natural language|text generation"
        r"|pre[- ]train|fine[- ]tun|bert|roberta|t5\b|encoder|decoder"
        r"|question answer|summariz|translat|sentiment|classif|neural network"
        r"|deep learn|machine learn|foundation model|multimodal|vision[- ]language"
        r"|diffusion model|generative|embedding|vector|semantic)",
        t,
    ):
        return "LLMs"
    return "Uncategorized"


# ─── Source lookups ────────────────────────────────────────────────────────────

async def get_source_id_by_kind(conn: asyncpg.Connection, kind: str) -> Optional[str]:
    """Return the UUID of the first enabled source row matching the given kind enum value."""
    row = await conn.fetchrow(
        "SELECT id FROM sources WHERE kind = $1 AND enabled = true ORDER BY created_at LIMIT 1",
        kind,
    )
    return str(row["id"]) if row else None


# ─── Fetchers ──────────────────────────────────────────────────────────────────

async def fetch_arxiv(
    client: httpx.AsyncClient,
    date_from: datetime,
    date_to: datetime,
) -> List[Dict]:
    df = date_from.strftime("%Y%m%d%H%M%S")
    dt = date_to.strftime("%Y%m%d%H%M%S")
    query = f"cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL+AND+submittedDate:[{df}+TO+{dt}]"
    url = (
        "http://export.arxiv.org/api/query"
        f"?search_query={query}"
        f"&sortBy=submittedDate&sortOrder=descending"
        f"&max_results={ARXIV_MAX}"
    )
    try:
        resp = await client.get(url, timeout=30)
        resp.raise_for_status()
    except Exception as e:
        log.warning(f"arXiv error {date_from.date()}→{date_to.date()}: {e}")
        return []

    results = []
    try:
        root = ET.fromstring(resp.text)
        ns = {"atom": "http://www.w3.org/2005/Atom"}
        for entry in root.findall("atom:entry", ns):
            eid   = (entry.findtext("atom:id", namespaces=ns) or "").strip()
            title = clean_text(entry.findtext("atom:title", namespaces=ns) or "", 500).replace("\n", " ")
            summary = clean_text(entry.findtext("atom:summary", namespaces=ns) or "", 1000)
            published_str = entry.findtext("atom:published", namespaces=ns) or ""
            if not title or not eid:
                continue
            try:
                pub_dt = datetime.fromisoformat(published_str.replace("Z", "+00:00"))
            except Exception:
                pub_dt = date_from
            results.append({
                "external_id": eid,
                "title": title,
                "url": eid,
                "summary": summary,
                "published_at": pub_dt,
                "category": infer_category(f"{title} {summary}"),
                "source": "arxiv",
                "raw": {"source": "arxiv"},
            })
    except ET.ParseError as e:
        log.warning(f"arXiv parse error: {e}")

    await asyncio.sleep(ARXIV_DELAY)
    return results


async def fetch_hn_algolia(
    client: httpx.AsyncClient,
    date_from: datetime,
    date_to: datetime,
) -> List[Dict]:
    """HN via Algolia — supports historical date range queries."""
    ts_from = int(date_from.timestamp())
    ts_to   = int(date_to.timestamp())
    queries = [
        f"https://hn.algolia.com/api/v1/search?tags=story&query=AI+LLM+language+model"
        f"&numericFilters=created_at_i>{ts_from},created_at_i<{ts_to}&hitsPerPage={HN_MAX}",
        f"https://hn.algolia.com/api/v1/search?tags=story&query=machine+learning+neural+network+GPT"
        f"&numericFilters=created_at_i>{ts_from},created_at_i<{ts_to}&hitsPerPage=50",
    ]
    hits: List[Dict] = []
    for q in queries:
        try:
            r = await client.get(q, timeout=20)
            r.raise_for_status()
            hits.extend(r.json().get("hits", []))
        except Exception:
            pass

    ai_re = re.compile(
        r"(\bAI\b|LLM|agent|GPT|Claude|Gemini|model|inference|open[- ]source|gpu|neural|deep.learn|transformer)",
        re.I,
    )
    results = []
    for hit in hits:
        title = hit.get("title") or ""
        if not title or not ai_re.search(title):
            continue
        eid  = str(hit.get("objectID", ""))
        link = hit.get("url") or f"https://news.ycombinator.com/item?id={hit.get('objectID')}"
        ts   = hit.get("created_at_i")
        pub_dt = datetime.fromtimestamp(ts, tz=timezone.utc) if ts else date_from
        results.append({
            "external_id": f"hn:{eid}",
            "title": title[:500],
            "url": link,
            "summary": f"{hit.get('points', 0)} points · {hit.get('num_comments', 0)} comments",
            "published_at": pub_dt,
            "category": infer_category(title),
            "source": "hackernews",
            "raw": {"source": "hackernews", "score": hit.get("points"), "by": hit.get("author")},
        })

    await asyncio.sleep(HN_DELAY)
    return results


async def fetch_openalex(
    client: httpx.AsyncClient,
    date_from: datetime,
    date_to: datetime,
) -> List[Dict]:
    df = date_from.strftime("%Y-%m-%d")
    dt = date_to.strftime("%Y-%m-%d")
    url = (
        "https://api.openalex.org/works"
        f"?filter=concepts.id:C154945302,open_access.is_oa:true"
        f",from_publication_date:{df},to_publication_date:{dt}"
        f"&sort=publication_date:desc"
        f"&per_page={OPENALEX_MAX}"
        f"&select=id,title,abstract_inverted_index,publication_date,primary_location,concepts"
    )
    try:
        resp = await client.get(
            url, timeout=20,
            headers={"User-Agent": "LifeOS-Archive/1.0 (mailto:admin@lifeos.local)"},
        )
        resp.raise_for_status()
        data = resp.json()
    except Exception as e:
        log.warning(f"OpenAlex error {df}→{dt}: {e}")
        return []

    def inverted_to_text(idx: Optional[Dict]) -> str:
        if not idx:
            return ""
        pairs: List[Tuple[int, str]] = [(pos, word) for word, positions in idx.items() for pos in positions]
        pairs.sort()
        return " ".join(w for _, w in pairs)

    results = []
    for w in data.get("results", []):
        title = clean_text(w.get("title") or "", 500)
        if not title:
            continue
        abstract = inverted_to_text(w.get("abstract_inverted_index"))[:1000]
        eid     = w.get("id") or ""
        landing = (w.get("primary_location") or {}).get("landing_page_url") or eid
        pub_str = w.get("publication_date") or ""
        try:
            pub_dt = datetime.fromisoformat(pub_str).replace(tzinfo=timezone.utc)
        except Exception:
            pub_dt = date_from
        concepts = [c.get("display_name") for c in (w.get("concepts") or []) if c.get("display_name")]
        results.append({
            "external_id": eid,
            "title": title,
            "url": landing,
            "summary": abstract,
            "published_at": pub_dt,
            "category": infer_category(f"{title} {abstract}"),
            "source": "openalex",
            "raw": {"source": "openalex", "concepts": concepts[:10]},
        })

    await asyncio.sleep(OPENALEX_DELAY)
    return results


# ─── DB insert ─────────────────────────────────────────────────────────────────

async def insert_signals(
    conn: asyncpg.Connection,
    signals: List[Dict],
    source_id: Optional[str],
    dry_run: bool,
    existing_hashes: Set[str],
) -> Tuple[int, Set[str]]:
    """Insert new signals (deduped by content_hash). Returns (inserted_count, updated_existing_hashes)."""
    inserted = 0
    for s in signals:
        chash = content_hash(s["title"], s.get("url") or s.get("external_id"))
        if chash in existing_hashes:
            continue
        existing_hashes.add(chash)
        if dry_run:
            inserted += 1
            continue
        try:
            result = await conn.execute(
                """
                INSERT INTO signals (
                    id, external_id, source_id, title, url, summary_raw,
                    published_at, category, content_hash, raw,
                    ingested_at, is_public_sample
                ) VALUES (
                    $1, $2, $3, $4, $5, $6,
                    $7, $8, $9, $10::jsonb,
                    now(), false
                )
                ON CONFLICT (content_hash) DO NOTHING
                """,
                uuid.uuid4(),
                s.get("external_id"),
                uuid.UUID(source_id) if source_id else None,
                s["title"],
                s.get("url"),
                s.get("summary"),
                s["published_at"],
                s["category"],
                chash,
                json.dumps(s.get("raw", {})),
            )
            if result != "INSERT 0 0":
                inserted += 1
        except Exception as e:
            log.warning(f"Insert error ({(s.get('external_id') or '')[:40]}): {e}")
    return inserted, existing_hashes


# ─── Scoring ───────────────────────────────────────────────────────────────────

async def score_signal(
    client: httpx.AsyncClient,
    signal_id: str,
    title: str,
    summary: str,
    category: str,
) -> Optional[dict]:
    """Call LiteLLM to score one signal. Returns dimension scores or None on error."""
    prompt = (
        f"Title: {title}\nCategory: {category}\nSummary: {summary[:1500]}\n\n"
        "Score this AI signal across dimensions (0-100 each). "
        "Reward novelty, infrastructure leverage, ecosystem-shifting moves. "
        "Penalize hype and incremental work.\n"
        'Return JSON: {"relevance":0,"novelty":0,"infrastructure":0,"enterprise":0,'
        '"opportunity":0,"strategic":0,"rationale":"..."}'
    )
    try:
        resp = await client.post(
            f"{LITELLM_URL}/v1/chat/completions",
            headers={"Authorization": f"Bearer {LITELLM_KEY}"},
            json={
                "model": SCORE_MODEL,
                "messages": [
                    {
                        "role": "system",
                        "content": "You are a LifeOS signal-intelligence scorer. Reply with JSON only.",
                    },
                    {"role": "user", "content": prompt},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.1,
            },
            timeout=30,
        )
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"]
        return json.loads(content)
    except Exception as e:
        log.debug(f"Score error for {signal_id[:8]}: {e}")
        return None


async def score_all_unscored(pool: asyncpg.Pool) -> int:
    """Score all unscored signals concurrently via LiteLLM. Returns count scored."""
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT s.id, s.title, s.summary_raw, s.category
            FROM signals s
            WHERE s.duplicate_of IS NULL
              AND NOT EXISTS (
                  SELECT 1 FROM signal_scores ss
                  WHERE ss.signal_id = s.id AND ss.scorer = 'lifeos-v1'
              )
            ORDER BY s.ingested_at DESC
            """
        )

    if not rows:
        log.info("  All signals already scored.")
        return 0

    log.info(f"  Scoring {len(rows)} signals (concurrency={SCORE_CONCURRENCY}) ...")
    scored = 0
    sem = asyncio.Semaphore(SCORE_CONCURRENCY)

    async def score_one(row: asyncpg.Record, client: httpx.AsyncClient) -> None:
        nonlocal scored
        async with sem:
            result = await score_signal(
                client,
                str(row["id"]),
                row["title"] or "",
                row["summary_raw"] or "",
                row["category"] or "Uncategorized",
            )
        if not result:
            return

        def clamp(k: str) -> int:
            return max(0, min(100, int(result.get(k, 50))))

        composite = round(
            clamp("relevance") * 0.2 + clamp("novelty") * 0.2 +
            clamp("infrastructure") * 0.15 + clamp("enterprise") * 0.15 +
            clamp("opportunity") * 0.15 + clamp("strategic") * 0.15
        )
        try:
            async with pool.acquire() as dconn:
                await dconn.executemany(
                    """
                    INSERT INTO signal_scores (signal_id, scorer, score, rationale)
                    VALUES ($1, $2, $3, $4)
                    ON CONFLICT (signal_id, scorer) DO NOTHING
                    """,
                    [
                        (row["id"], "lifeos-v1",      composite,               result.get("rationale", "")[:400]),
                        (row["id"], "relevance",       clamp("relevance"),      None),
                        (row["id"], "novelty",         clamp("novelty"),        None),
                        (row["id"], "infrastructure",  clamp("infrastructure"), None),
                        (row["id"], "enterprise",      clamp("enterprise"),     None),
                        (row["id"], "opportunity",     clamp("opportunity"),    None),
                        (row["id"], "strategic",       clamp("strategic"),      None),
                    ],
                )
            scored += 1
        except Exception as e:
            log.debug(f"DB write error: {e}")

    async with httpx.AsyncClient(timeout=60) as client:
        tasks = [score_one(row, client) for row in rows]
        for i, coro in enumerate(asyncio.as_completed(tasks), 1):
            await coro
            if i % 200 == 0:
                log.info(f"    ... {i}/{len(rows)} processed, {scored} scored OK")

    return scored


# ─── Synthesis worker calls ────────────────────────────────────────────────────

async def call_synthesis(
    client: httpx.AsyncClient,
    path: str,
    payload: dict,
    label: str,
) -> dict:
    log.info(f"  Synthesis → {label} ...")
    try:
        resp = await client.post(f"{SYNTHESIS_URL}{path}", json=payload, timeout=600)
        resp.raise_for_status()
        return resp.json()
    except Exception as e:
        log.error(f"  {label} failed: {e}")
        return {}


# ─── cluster_history backfill ──────────────────────────────────────────────────

async def backfill_cluster_history(conn: asyncpg.Connection) -> int:
    """Build cluster_history rows from actual signal published_at dates."""
    rows = await conn.fetch(
        """
        SELECT
            cs.cluster_id::text,
            TO_CHAR(DATE_TRUNC('week', s.published_at AT TIME ZONE 'UTC'), 'IYYY"-W"IW') AS week_iso,
            COUNT(*)::int AS signal_count,
            AVG(COALESCE(ss.score, 0))::float AS avg_score,
            COALESCE(
                jsonb_agg(DISTINCT s.category) FILTER (WHERE s.category IS NOT NULL),
                '[]'::jsonb
            ) AS top_keywords
        FROM cluster_signals cs
        JOIN signals s ON s.id = cs.signal_id
        LEFT JOIN signal_scores ss ON ss.signal_id = cs.signal_id AND ss.scorer = 'lifeos-v1'
        WHERE s.published_at IS NOT NULL
          AND s.duplicate_of IS NULL
        GROUP BY cs.cluster_id, week_iso
        """
    )
    if not rows:
        log.warning("  No cluster_signals found — run cluster step first.")
        return 0

    count = 0
    for row in rows:
        try:
            await conn.execute(
                """
                INSERT INTO cluster_history (id, cluster_id, week_iso, signal_count, avg_score, top_keywords)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT (cluster_id, week_iso) DO UPDATE
                  SET signal_count = EXCLUDED.signal_count,
                      avg_score    = EXCLUDED.avg_score,
                      top_keywords = EXCLUDED.top_keywords
                """,
                uuid.uuid4(),
                uuid.UUID(row["cluster_id"]),
                row["week_iso"],
                row["signal_count"],
                row["avg_score"],
                json.dumps(row["top_keywords"]),
            )
            count += 1
        except Exception as e:
            log.debug(f"cluster_history insert error: {e}")

    return count


# ─── Main ──────────────────────────────────────────────────────────────────────

async def main(dry_run: bool, weeks_back: int, skip_score: bool) -> None:
    tag = "[DRY RUN] " if dry_run else ""
    log.info(f"{tag}Starting historical backfill — {weeks_back} weeks back")
    log.info(f"  DATABASE_URL:  {DATABASE_URL}")
    log.info(f"  SYNTHESIS_URL: {SYNTHESIS_URL}")
    log.info(f"  LITELLM_URL:   {LITELLM_URL}")

    conn = await asyncpg.connect(DATABASE_URL)
    log.info("Connected to PostgreSQL.")

    # Look up sources by kind (must be seeded via init.sql)
    arxiv_src    = await get_source_id_by_kind(conn, "arxiv")
    hn_src       = await get_source_id_by_kind(conn, "hackernews")
    openalex_src = await get_source_id_by_kind(conn, "openalex")
    log.info(
        f"Source IDs — arXiv:{arxiv_src and arxiv_src[:8]} "
        f"HN:{hn_src and hn_src[:8]} "
        f"OAlex:{openalex_src and openalex_src[:8]}"
    )

    # Load existing content_hashes for fast in-memory dedup
    existing_hashes: Set[str] = set()
    if not dry_run:
        rows = await conn.fetch("SELECT content_hash FROM signals WHERE content_hash IS NOT NULL")
        existing_hashes = {r["content_hash"] for r in rows}
        log.info(f"Existing signals in DB: {len(existing_hashes)}")

    # Build (date_from, date_to) windows going back weeks_back weeks
    now    = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    oldest = now - timedelta(weeks=weeks_back)
    windows: List[Tuple[datetime, datetime]] = []
    cursor = oldest
    while cursor < now:
        end = min(cursor + timedelta(days=14), now)
        windows.append((cursor, end))
        cursor = end

    log.info(f"Fetching {len(windows)} windows × 14 days ({oldest.date()} → {now.date()})")

    total_fetched  = 0
    total_inserted = 0

    async with httpx.AsyncClient(
        headers={"User-Agent": "LifeOS-Archive/1.0"},
        follow_redirects=True,
    ) as client:
        for i, (wfrom, wto) in enumerate(windows, 1):
            log.info(f"Window {i}/{len(windows)}: {wfrom.date()} → {wto.date()}")

            arxiv_sigs    = await fetch_arxiv(client, wfrom, wto)
            hn_sigs       = await fetch_hn_algolia(client, wfrom, wto)
            openalex_sigs = await fetch_openalex(client, wfrom, wto)

            window_signals = arxiv_sigs + hn_sigs + openalex_sigs
            total_fetched += len(window_signals)

            if not window_signals:
                log.info("  → nothing fetched this window")
                continue

            log.info(
                f"  arXiv:{len(arxiv_sigs)} HN:{len(hn_sigs)} OAlex:{len(openalex_sigs)}"
            )

            src_map = {"arxiv": arxiv_src, "hackernews": hn_src, "openalex": openalex_src}
            for s in window_signals:
                src = src_map.get(s["source"])
                n, existing_hashes = await insert_signals(conn, [s], src, dry_run, existing_hashes)
                total_inserted += n

            log.info(f"  → {total_inserted} total inserted so far")

    log.info(f"Ingestion complete — fetched:{total_fetched}  inserted:{total_inserted}")

    if dry_run:
        log.info("[DRY RUN] Skipping pipeline. Done.")
        await conn.close()
        return

    # ── 1. Embed all unembedded signals via synthesis worker
    log.info("=== STEP 1: Embedding unembedded signals ===")
    total_embedded = 0
    async with httpx.AsyncClient(timeout=600) as client:
        batch = 0
        while True:
            batch += 1
            result = await call_synthesis(client, "/embed", {"signal_ids": []}, f"embed batch {batch}")
            n = result.get("embedded", 0)
            total_embedded += n
            log.info(f"  Embed batch {batch}: {n} (total: {total_embedded})")
            if n == 0:
                break
            await asyncio.sleep(2)
    log.info(f"  Embedding complete — {total_embedded} signals embedded")

    # ── 2. Entity assignment for newly embedded signals
    log.info("=== STEP 2: Assigning market entities ===")
    async with httpx.AsyncClient(timeout=300) as client:
        result = await call_synthesis(
            client, "/entities/assign",
            {"limit": 500, "run_rollup": False},
            "entities/assign",
        )
        log.info(f"  Entities assigned: {result}")

    # ── 3. Score unscored signals via LiteLLM
    if skip_score:
        log.info("=== STEP 3: Scoring — SKIPPED (--skip-score) ===")
        total_scored = 0
    else:
        log.info("=== STEP 3: Scoring unscored signals ===")
        pool = await asyncpg.create_pool(DATABASE_URL, min_size=2, max_size=6)
        total_scored = await score_all_unscored(pool)
        await pool.close()
        log.info(f"  Scoring complete — {total_scored} signals scored")

    # ── 4. Cluster all signals
    log.info("=== STEP 4: Clustering signals ===")
    async with httpx.AsyncClient(timeout=300) as client:
        result = await call_synthesis(client, "/cluster", {}, "cluster")
        log.info(f"  Cluster result: {result}")

    # ── 5. Backfill cluster_history from published_at dates
    log.info("=== STEP 5: Backfilling cluster_history ===")
    history_rows = await backfill_cluster_history(conn)
    log.info(f"  cluster_history rows written: {history_rows}")

    # ── 6. Trend prediction
    log.info("=== STEP 6: Running trend prediction ===")
    async with httpx.AsyncClient(timeout=120) as client:
        result = await call_synthesis(client, "/trend-predict", {"top_n": 50}, "trend-predict")
        log.info(f"  Trend predict result: {result}")

    # ── 7. Summary
    total_signals   = await conn.fetchval("SELECT COUNT(*) FROM signals")
    scored_signals  = await conn.fetchval("SELECT COUNT(DISTINCT signal_id) FROM signal_scores WHERE scorer = 'lifeos-v1'")
    total_history   = await conn.fetchval("SELECT COUNT(*) FROM cluster_history")
    distinct_weeks  = await conn.fetchval("SELECT COUNT(DISTINCT week_iso) FROM cluster_history")
    flagged         = await conn.fetchval(
        "SELECT COUNT(*) FROM cluster_predictions WHERE confidence >= 0.7"
    )

    log.info("")
    log.info("=" * 60)
    log.info("BACKFILL COMPLETE")
    log.info(f"  Total signals in DB:         {total_signals}")
    log.info(f"  Signals with lifeos-v1 score:{scored_signals}")
    log.info(f"  cluster_history rows:        {total_history}")
    log.info(f"  Distinct weeks covered:      {distinct_weeks}")
    log.info(f"  Flagged rising clusters:     {flagged}")
    log.info("=" * 60)

    await conn.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="LifeOS historical signal backfill")
    parser.add_argument("--dry-run",    action="store_true",  help="Count only, no DB writes")
    parser.add_argument("--weeks",      type=int, default=WEEKS_BACK, help="Weeks to backfill (default: 80)")
    parser.add_argument("--skip-score", action="store_true",  help="Skip LiteLLM scoring step")
    args = parser.parse_args()
    asyncio.run(main(args.dry_run, args.weeks, args.skip_score))
