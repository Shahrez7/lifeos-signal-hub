"""
Fix trend data — rebuilds cluster_history with MONTHLY aggregation
to eliminate the alternating arXiv batch artifact, then updates
cluster signal counts and re-runs trend prediction.

Run inside synthesis-worker:
  docker cp scripts/fix_trend_data.py infrastructure-synthesis-worker-1:/app/
  docker exec infrastructure-synthesis-worker-1 python3 /app/fix_trend_data.py
"""
import asyncio
import json
import logging
import os
import uuid
from datetime import datetime, timezone

import asyncpg
import httpx

DATABASE_URL  = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@postgres:5432/lifeos")
SYNTHESIS_URL = "http://localhost:8001"

logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(levelname)-7s  %(message)s", datefmt="%H:%M:%S")
log = logging.getLogger("fix_trends")


async def main() -> None:
    conn = await asyncpg.connect(DATABASE_URL)

    # ── 1. Wipe cluster_history and rebuild with monthly aggregation
    log.info("=== STEP 1: Rebuilding cluster_history (monthly) ===")
    await conn.execute("DELETE FROM cluster_history")
    await conn.execute("DELETE FROM cluster_predictions")

    rows = await conn.fetch(
        """
        SELECT
            cs.cluster_id::text,
            TO_CHAR(DATE_TRUNC('month', s.published_at AT TIME ZONE 'UTC'), 'YYYY-MM') AS month_iso,
            COUNT(*)::int  AS signal_count,
            AVG(COALESCE(ss.score, 0))::float AS avg_score,
            COALESCE(
                jsonb_agg(DISTINCT s.category) FILTER (WHERE s.category IS NOT NULL),
                '[]'::jsonb
            ) AS top_keywords
        FROM cluster_signals cs
        JOIN signals s ON s.id = cs.signal_id
        LEFT JOIN signal_scores ss
               ON ss.signal_id = cs.signal_id AND ss.scorer = 'lifeos-v1'
        WHERE s.published_at IS NOT NULL
          AND s.published_at >= NOW() - INTERVAL '24 months'
          AND s.published_at <= NOW() + INTERVAL '7 days'
          AND s.duplicate_of IS NULL
        GROUP BY cs.cluster_id, month_iso
        ORDER BY cs.cluster_id, month_iso
        """
    )
    log.info(f"  {len(rows)} monthly cluster-history rows to write")

    written = 0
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
                row["month_iso"],
                row["signal_count"],
                row["avg_score"],
                json.dumps(row["top_keywords"]),
            )
            written += 1
        except Exception as e:
            log.debug(f"  Insert error: {e}")
    log.info(f"  Wrote {written} rows — {len(set(r['month_iso'] for r in rows))} distinct months")

    # ── 2. Update clusters.signal_count / prev_count / velocity / momentum
    log.info("=== STEP 2: Updating cluster metadata ===")
    cluster_rows = await conn.fetch("SELECT id, label FROM clusters")
    current_month = datetime.now(timezone.utc).strftime("%Y-%m")

    # signal_count = current partial month (genuinely smaller — honest display)
    # prev_count   = last complete month (naturally larger — fair comparison baseline)
    # velocity/momentum derived from the same two values shown in the UI
    await conn.execute(
        """
        UPDATE clusters c
        SET
          signal_count = sub.this_mo,
          prev_count   = sub.prev_mo,
          velocity_pct = ROUND(((sub.this_mo::numeric - sub.prev_mo) / GREATEST(sub.prev_mo, 1)) * 100),
          momentum = CASE
            WHEN ROUND(((sub.this_mo::numeric - sub.prev_mo) / GREATEST(sub.prev_mo, 1)) * 100) > 10  THEN 'rising'::cluster_momentum
            WHEN ROUND(((sub.this_mo::numeric - sub.prev_mo) / GREATEST(sub.prev_mo, 1)) * 100) < -10 THEN 'fading'::cluster_momentum
            ELSE 'stable'::cluster_momentum
          END,
          week_iso = $1
        FROM (
          SELECT
            cs.cluster_id,
            COUNT(CASE WHEN TO_CHAR(s.published_at AT TIME ZONE 'UTC','YYYY-MM') = TO_CHAR(NOW(),'YYYY-MM')                    THEN 1 END)::int AS this_mo,
            COUNT(CASE WHEN TO_CHAR(s.published_at AT TIME ZONE 'UTC','YYYY-MM') = TO_CHAR(NOW()-INTERVAL '1 month','YYYY-MM') THEN 1 END)::int AS prev_mo
          FROM cluster_signals cs
          JOIN signals s ON s.id = cs.signal_id
          WHERE s.duplicate_of IS NULL
          GROUP BY cs.cluster_id
        ) sub
        WHERE c.id = sub.cluster_id
        """,
        current_month,
    )

    log.info(f"  Updated {len(cluster_rows)} clusters")

    # ── 3. Print sample to verify
    sample = await conn.fetch(
        "SELECT label, signal_count, prev_count, velocity_pct, momentum, week_iso FROM clusters ORDER BY signal_count DESC LIMIT 10"
    )
    log.info("  Top clusters after update:")
    for r in sample:
        log.info(f"    [{r['momentum']:7}] {r['label'][:45]:45}  this={r['signal_count']:4}  prev={r['prev_count']:4}  v={r['velocity_pct']:+5}%")

    # ── 4. Re-run trend predict
    log.info("=== STEP 3: Running trend prediction ===")
    async with httpx.AsyncClient(timeout=120) as client:
        try:
            resp = await client.post(f"{SYNTHESIS_URL}/trend-predict", json={"top_n": 50})
            resp.raise_for_status()
            result = resp.json()
            log.info(f"  Result: {result}")
        except Exception as e:
            log.error(f"  trend-predict failed: {e}")

    # ── Summary
    total_hist  = await conn.fetchval("SELECT COUNT(*) FROM cluster_history")
    dist_months = await conn.fetchval("SELECT COUNT(DISTINCT week_iso) FROM cluster_history")
    flagged     = await conn.fetchval(
        "SELECT COUNT(*) FROM cluster_predictions WHERE confidence::float >= 0.7"
    )
    rising = await conn.fetchval("SELECT COUNT(*) FROM clusters WHERE momentum = 'rising'")

    log.info("")
    log.info("=" * 60)
    log.info("FIX COMPLETE")
    log.info(f"  cluster_history rows:     {total_hist}")
    log.info(f"  Distinct months:          {dist_months}")
    log.info(f"  Rising clusters:          {rising}")
    log.info(f"  High-confidence preds:    {flagged}")
    log.info("=" * 60)

    await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
