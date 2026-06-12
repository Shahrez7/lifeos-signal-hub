"""POST /trend-predict — cluster trend analysis using OLS + MACD + z-score."""
import math
import os
from datetime import datetime, timezone

import asyncpg
import httpx
from fastapi import APIRouter

router = APIRouter()

DATABASE_URL    = os.environ.get("DATABASE_URL", "postgresql://lifeos:lifeos@localhost:5432/lifeos")
LITELLM_URL     = os.environ.get("AI_GATEWAY_URL", "http://litellm:4000")
LITELLM_KEY     = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
NARRATIVE_MODEL = os.environ.get("DEBATE_MODEL", "gpt-4o-mini")

# ─── Trend analysis ────────────────────────────────────────────────────────────
# Three independent signals combined into one trend score:
#
#   1. OLS linear regression slope (50%) — is the long-run series consistently
#      growing?  Normalised by the mean so it's a "% change per month" figure.
#
#   2. MACD — 3-month SMA vs 9-month SMA crossover (35%) — has the recent
#      average crossed above/below the medium-term baseline?
#
#   3. Z-score of the most recent complete month (15%) — is the latest data
#      point unusually high or low relative to the full history?
#
# r² gates the regression signal: if the regression line doesn't explain at
# least 15% of the variance the series is too noisy to trust the slope, so
# we fall back to MACD + z-score only.
#
# Confidence is mapped from trend_score via a logistic function so it saturates
# smoothly at 0 and 1 rather than clipping.

def _ols(series: list[float]) -> tuple[float, float, float]:
    """Returns (slope, r², mean)."""
    n = len(series)
    if n < 2:
        return 0.0, 0.0, series[0] if series else 0.0
    mean_x = (n - 1) / 2
    mean_y = sum(series) / n
    ss_xx  = sum((i - mean_x) ** 2 for i in range(n))
    ss_xy  = sum((i - mean_x) * (y - mean_y) for i, y in enumerate(series))
    slope  = ss_xy / ss_xx if ss_xx else 0.0
    ss_tot = sum((y - mean_y) ** 2 for y in series)
    ss_res = sum((y - (mean_y + slope * (i - mean_x))) ** 2 for i, y in enumerate(series))
    r2     = max(0.0, 1 - ss_res / ss_tot) if ss_tot else 0.0
    return slope, r2, mean_y


def _sma(series: list[float], period: int) -> float:
    window = series[-period:]
    return sum(window) / len(window)


def _stddev(series: list[float], mean: float) -> float:
    if len(series) < 2:
        return 0.0
    return math.sqrt(sum((y - mean) ** 2 for y in series) / len(series))


def _logistic_confidence(score: float, scale: float = 12.0) -> float:
    """Maps trend_score → [0, 1] via logistic function.  score=0 → 0.5."""
    return 1.0 / (1.0 + math.exp(-scale * score))


def analyse_trend(series: list[float]) -> dict:
    """
    Returns:
      momentum      : 'rising' | 'stable' | 'fading'
      velocity_pct  : int   — regression slope as % of mean per month
      confidence    : float — logistic-mapped trend score (0–1)
      trend_score   : float — raw composite score
      model         : str   — description of signals used
    """
    if len(series) < 3:
        return dict(momentum="stable", velocity_pct=0, confidence=0.5,
                    trend_score=0.0, model="insufficient_data")

    slope, r2, mean = _ols(series)
    norm_slope = slope / mean if mean else 0.0

    short_period = 3
    long_period  = min(9, len(series))
    short_sma    = _sma(series, short_period)
    long_sma     = _sma(series, long_period)
    macd_ratio   = (short_sma - long_sma) / long_sma if long_sma else 0.0

    sd      = _stddev(series, mean)
    z_score = (series[-1] - mean) / sd if sd else 0.0
    z_norm  = z_score / 3.0  # normalise to ≈ [-1, 1]

    trend_score = 0.50 * norm_slope + 0.35 * macd_ratio + 0.15 * z_norm
    effective   = trend_score if r2 >= 0.15 else (0.60 * macd_ratio + 0.40 * z_norm)

    confidence   = _logistic_confidence(effective)
    velocity_pct = round(norm_slope * 100)
    momentum     = ("rising" if effective >  0.08 else
                    "fading" if effective < -0.08 else "stable")
    model = f"ols_r2={r2:.2f}+macd+zscore"

    return dict(momentum=momentum, velocity_pct=velocity_pct,
                confidence=round(confidence, 4), trend_score=round(effective, 4),
                model=model)


# ─── Narrative generation ──────────────────────────────────────────────────────

async def _generate_narrative(label: str, series: list[float], result: dict) -> str:
    vel  = result["velocity_pct"]
    conf = result["confidence"]
    prompt = (
        f"The '{label}' AI signal cluster shows a {'rising' if vel > 0 else 'declining'} trend.\n"
        f"Monthly signal counts (last {len(series)} months): {[round(v) for v in series[-8:]]}.\n"
        f"Trend: {vel:+d}% per month on average | confidence: {conf:.0%}.\n\n"
        "In 2-3 sentences, explain WHY this cluster is moving in this direction. "
        "Be specific about what technology shift or market dynamic is driving it."
    )
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"{LITELLM_URL}/v1/chat/completions",
                headers={"Authorization": f"Bearer {LITELLM_KEY}"},
                json={"model": NARRATIVE_MODEL,
                      "messages": [{"role": "user", "content": prompt}],
                      "temperature": 0.7},
            )
            if resp.status_code == 200:
                return resp.json()["choices"][0]["message"]["content"]
    except Exception:
        pass
    return ""


# ─── Endpoint ──────────────────────────────────────────────────────────────────

@router.post("/trend-predict")
async def trend_predict():
    conn    = await asyncpg.connect(DATABASE_URL)
    period  = datetime.now(timezone.utc).strftime("%Y-%m")
    predictions_written = 0
    snapshots_written   = 0

    try:
        cluster_rows = await conn.fetch(
            "SELECT id, label FROM clusters ORDER BY label"
        )

        for cluster in cluster_rows:
            cid   = cluster["id"]
            label = cluster["label"]

            # ── 1. Snapshot: write actual signal count for this month
            actual_count = await conn.fetchval(
                """SELECT COUNT(*) FROM cluster_signals cs
                   JOIN signals s ON s.id = cs.signal_id
                   WHERE cs.cluster_id = $1
                     AND s.published_at >= date_trunc('month', now())
                     AND s.duplicate_of IS NULL""",
                cid,
            ) or 0

            await conn.execute(
                """INSERT INTO cluster_history (cluster_id, week_iso, signal_count)
                   VALUES ($1, $2, $3)
                   ON CONFLICT (cluster_id, week_iso)
                   DO UPDATE SET signal_count = EXCLUDED.signal_count""",
                cid, period, actual_count,
            )
            snapshots_written += 1

            # ── 2. Load complete historical months (exclude current partial month)
            hist_rows = await conn.fetch(
                """SELECT signal_count FROM cluster_history
                   WHERE cluster_id = $1
                     AND week_iso ~ '^\d{4}-\d{2}$'
                     AND week_iso < $2
                   ORDER BY week_iso ASC
                   LIMIT 24""",
                cid, period,
            )
            series = [float(r["signal_count"]) for r in hist_rows]

            if len(series) < 3:
                continue

            # ── 3. Compute trend
            result = analyse_trend(series)

            # ── 4. Update clusters table so other services see current momentum
            prev_count = await conn.fetchval(
                """SELECT COUNT(*) FROM cluster_signals cs
                   JOIN signals s ON s.id = cs.signal_id
                   WHERE cs.cluster_id = $1
                     AND TO_CHAR(s.published_at AT TIME ZONE 'UTC','YYYY-MM')
                         = TO_CHAR(NOW() - INTERVAL '1 month','YYYY-MM')
                     AND s.duplicate_of IS NULL""",
                cid,
            ) or 0

            await conn.execute(
                """UPDATE clusters
                   SET momentum     = $1::cluster_momentum,
                       velocity_pct = $2,
                       signal_count = $3,
                       prev_count   = $4,
                       week_iso     = $5
                   WHERE id = $6""",
                result["momentum"], result["velocity_pct"],
                actual_count, int(prev_count), period, cid,
            )

            # ── 5. Write prediction record
            # projected_growth = where we expect the series to be next month
            # expressed as % change from the most recent complete month
            last_complete = series[-1] if series else 0
            slope, _, mean = _ols(series)
            projected_next = last_complete + slope
            growth_pct = ((projected_next - last_complete) / max(last_complete, 1)) * 100

            # Narrative only for statistically significant trends
            narrative = ""
            if result["confidence"] >= 0.72:
                narrative = await _generate_narrative(label, series, result)

            await conn.execute(
                """INSERT INTO cluster_predictions
                     (cluster_id, week_iso, projected_growth, confidence,
                      narrative_text, model)
                   VALUES ($1, $2, $3, $4, $5, $6)
                   ON CONFLICT (cluster_id, week_iso) DO UPDATE
                     SET projected_growth = EXCLUDED.projected_growth,
                         confidence       = EXCLUDED.confidence,
                         narrative_text   = EXCLUDED.narrative_text,
                         model            = EXCLUDED.model""",
                cid, period,
                str(round(growth_pct, 2)),
                str(round(result["confidence"], 4)),
                narrative or None,
                result["model"],
            )
            predictions_written += 1

        return {
            "period":               period,
            "snapshots_written":    snapshots_written,
            "predictions_written":  predictions_written,
        }
    finally:
        await conn.close()


@router.get("/trend-predict/flagged")
async def flagged_predictions():
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        rows = await conn.fetch(
            """SELECT cp.cluster_id, cp.week_iso, cp.projected_growth,
                      cp.confidence, cp.narrative_text, cp.model,
                      c.label, c.momentum, c.velocity_pct
               FROM cluster_predictions cp
               JOIN clusters c ON c.id = cp.cluster_id
               WHERE cp.confidence::float >= 0.72
               ORDER BY cp.confidence::float DESC, cp.week_iso DESC
               LIMIT 20"""
        )
        return [
            {
                "cluster_id":       str(r["cluster_id"]),
                "cluster_label":    r["label"],
                "week_iso":         r["week_iso"],
                "projected_growth": float(r["projected_growth"] or 0),
                "confidence":       float(r["confidence"] or 0),
                "momentum":         r["momentum"],
                "velocity_pct":     r["velocity_pct"],
                "narrative":        r["narrative_text"],
                "model":            r["model"],
            }
            for r in rows
        ]
    finally:
        await conn.close()
