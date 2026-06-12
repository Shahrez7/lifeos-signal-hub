"""
Bulk cluster assignment using Qdrant embeddings + numpy cosine similarity.

Assigns ALL unassigned signals to the nearest existing cluster centroid,
then rebuilds cluster_history and runs trend prediction.

Run inside synthesis-worker:
  docker compose cp scripts/bulk_cluster_assign.py synthesis-worker:/app/
  docker compose exec synthesis-worker python3 /app/bulk_cluster_assign.py
"""
import asyncio
import json
import logging
import os
import uuid

import asyncpg
import httpx
import numpy as np
from qdrant_client import QdrantClient

DATABASE_URL   = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@postgres:5432/lifeos")
QDRANT_URL     = os.environ.get("QDRANT_URL", "http://qdrant:6333")
COLLECTION     = os.environ.get("QDRANT_COLLECTION", "signals")
SYNTHESIS_URL  = "http://localhost:8001"
BATCH_SIZE     = 500  # Qdrant retrieve batch size

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("bulk_assign")


def cosine_matrix(vectors: np.ndarray, centroids: np.ndarray) -> np.ndarray:
    """Return (n_vectors, n_centroids) cosine similarity matrix."""
    v_norm = vectors  / (np.linalg.norm(vectors,   axis=1, keepdims=True) + 1e-8)
    c_norm = centroids / (np.linalg.norm(centroids, axis=1, keepdims=True) + 1e-8)
    return v_norm @ c_norm.T


async def backfill_cluster_history(conn: asyncpg.Connection) -> int:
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
        LEFT JOIN signal_scores ss ON ss.signal_id = cs.signal_id
        WHERE s.published_at IS NOT NULL
          AND s.duplicate_of IS NULL
        GROUP BY cs.cluster_id, week_iso
        """
    )
    if not rows:
        log.warning("No cluster_signals found — nothing to backfill.")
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


async def main() -> None:
    conn = await asyncpg.connect(DATABASE_URL)
    qd   = QdrantClient(url=QDRANT_URL)

    # ── 1. Load existing clusters
    log.info("=== STEP 1: Loading existing clusters ===")
    cluster_rows = await conn.fetch(
        """
        SELECT DISTINCT ON (label) id, label, week_iso
        FROM clusters
        ORDER BY label, week_iso DESC
        """
    )
    if not cluster_rows:
        log.error("No clusters found — run /cluster first to create seed clusters.")
        await conn.close()
        return

    cluster_ids    = [str(r["id"]) for r in cluster_rows]
    cluster_labels = [r["label"] for r in cluster_rows]
    log.info(f"  Found {len(cluster_ids)} clusters: {', '.join(cluster_labels)}")

    # ── 2. Compute cluster centroids from already-assigned signals
    log.info("=== STEP 2: Computing cluster centroids ===")
    centroids = []
    valid_cluster_ids   = []
    valid_cluster_labels = []

    for cid, label in zip(cluster_ids, cluster_labels):
        assigned_rows = await conn.fetch(
            "SELECT signal_id::text FROM cluster_signals WHERE cluster_id = $1",
            uuid.UUID(cid),
        )
        if not assigned_rows:
            log.info(f"  Skipping cluster '{label}' — no assigned signals")
            continue

        signal_ids = [r["signal_id"] for r in assigned_rows]
        # Retrieve in batches
        vecs = []
        for i in range(0, len(signal_ids), BATCH_SIZE):
            batch = signal_ids[i:i + BATCH_SIZE]
            points = qd.retrieve(collection_name=COLLECTION, ids=batch, with_vectors=True)
            for p in points:
                if p.vector is not None:
                    vecs.append(p.vector)

        if not vecs:
            log.info(f"  Skipping cluster '{label}' — no Qdrant vectors found")
            continue

        centroid = np.mean(np.array(vecs, dtype=np.float32), axis=0)
        centroids.append(centroid)
        valid_cluster_ids.append(cid)
        valid_cluster_labels.append(label)
        log.info(f"  Cluster '{label}': centroid from {len(vecs)} vectors")

    if not centroids:
        log.error("No centroids could be computed. Aborting.")
        await conn.close()
        return

    centroids_matrix = np.array(centroids, dtype=np.float32)  # (n_clusters, dim)
    log.info(f"  Centroids matrix: {centroids_matrix.shape}")

    # ── 3. Find all unassigned signals (not yet in cluster_signals)
    log.info("=== STEP 3: Finding unassigned signals ===")
    unassigned_rows = await conn.fetch(
        """
        SELECT id::text FROM signals
        WHERE duplicate_of IS NULL
          AND embedded_at IS NOT NULL
          AND id NOT IN (
              SELECT DISTINCT signal_id FROM cluster_signals
          )
        """
    )
    unassigned_ids = [r["id"] for r in unassigned_rows]
    log.info(f"  Unassigned signals with embeddings: {len(unassigned_ids)}")

    if not unassigned_ids:
        log.info("  All signals already assigned.")
    else:
        # ── 4. Retrieve embeddings and assign
        log.info("=== STEP 4: Fetching embeddings and assigning ===")
        assignments: list[tuple[str, str]] = []  # (cluster_id, signal_id)
        total_retrieved = 0
        skipped_no_vec  = 0

        for i in range(0, len(unassigned_ids), BATCH_SIZE):
            batch_ids = unassigned_ids[i:i + BATCH_SIZE]
            points    = qd.retrieve(collection_name=COLLECTION, ids=batch_ids, with_vectors=True)

            id_to_vec = {str(p.id): p.vector for p in points if p.vector is not None}
            skipped_no_vec += len(batch_ids) - len(id_to_vec)

            if not id_to_vec:
                continue

            sids  = list(id_to_vec.keys())
            vecs  = np.array(list(id_to_vec.values()), dtype=np.float32)
            sims  = cosine_matrix(vecs, centroids_matrix)          # (batch, n_clusters)
            best  = np.argmax(sims, axis=1)

            for j, sid in enumerate(sids):
                assignments.append((valid_cluster_ids[best[j]], sid))

            total_retrieved += len(id_to_vec)
            if (i // BATCH_SIZE + 1) % 5 == 0:
                log.info(f"  ... processed {total_retrieved}/{len(unassigned_ids)} signals")

        log.info(f"  Retrieved {total_retrieved} vectors, skipped {skipped_no_vec} without embeddings")
        log.info(f"  Assignments ready: {len(assignments)}")

        # ── 5. Bulk-insert into cluster_signals
        log.info("=== STEP 5: Inserting cluster_signals ===")
        inserted = 0
        for i in range(0, len(assignments), 1000):
            batch = assignments[i:i + 1000]
            try:
                await conn.executemany(
                    """INSERT INTO cluster_signals (cluster_id, signal_id)
                       VALUES ($1, $2) ON CONFLICT DO NOTHING""",
                    [(uuid.UUID(cid), uuid.UUID(sid)) for cid, sid in batch],
                )
                inserted += len(batch)
            except Exception as e:
                log.warning(f"  Insert batch error: {e}")
        log.info(f"  Inserted {inserted} cluster_signal rows")

        # Log distribution
        dist: dict[str, int] = {}
        for cid, _ in assignments:
            lbl = valid_cluster_labels[valid_cluster_ids.index(cid)]
            dist[lbl] = dist.get(lbl, 0) + 1
        for lbl, cnt in sorted(dist.items(), key=lambda x: -x[1]):
            log.info(f"    {lbl}: {cnt} signals")

    # ── 6. Rebuild cluster_history
    log.info("=== STEP 6: Rebuilding cluster_history ===")
    history_rows = await backfill_cluster_history(conn)
    log.info(f"  cluster_history rows written: {history_rows}")

    # ── 7. Run trend prediction
    log.info("=== STEP 7: Running trend prediction ===")
    async with httpx.AsyncClient(timeout=120) as client:
        try:
            resp = await client.post(f"{SYNTHESIS_URL}/trend-predict", json={"top_n": 50})
            resp.raise_for_status()
            result = resp.json()
            log.info(f"  Trend predict: {result}")
        except Exception as e:
            log.error(f"  Trend predict failed: {e}")

    # ── Summary
    total_cs   = await conn.fetchval("SELECT COUNT(*) FROM cluster_signals")
    total_hist = await conn.fetchval("SELECT COUNT(*) FROM cluster_history")
    weeks      = await conn.fetchval("SELECT COUNT(DISTINCT week_iso) FROM cluster_history")
    flagged    = await conn.fetchval(
        "SELECT COUNT(*) FROM cluster_predictions WHERE confidence >= 0.7"
    )

    log.info("")
    log.info("=" * 60)
    log.info("BULK ASSIGN COMPLETE")
    log.info(f"  cluster_signals rows:          {total_cs}")
    log.info(f"  cluster_history rows:          {total_hist}")
    log.info(f"  Distinct weeks covered:        {weeks}")
    log.info(f"  Flagged rising clusters:       {flagged}")
    log.info("=" * 60)

    await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
