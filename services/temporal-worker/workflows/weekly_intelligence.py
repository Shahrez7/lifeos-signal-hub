"""WeeklyIntelligenceWorkflow — full autonomous weekly pipeline via Temporal."""
import asyncio
from datetime import timedelta

from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    from activities.ingest  import run_ingest, run_embed, run_score
    from activities.cluster import run_cluster
    from activities.analyze import run_analyze
    from activities.generate import generate_content
    from activities.debate  import run_debate
    from activities.publish import publish_to_ghost, publish_to_listmonk

RETRY = RetryPolicy(maximum_attempts=3, initial_interval=timedelta(seconds=10),
                    backoff_coefficient=2.0, maximum_interval=timedelta(minutes=5))


@workflow.defn(name="WeeklyIntelligenceWorkflow")
class WeeklyIntelligenceWorkflow:
    """
    Full weekly pipeline:
      ingest → embed → score → cluster → analyze → generate → debate → review_gate → publish
    """

    def __init__(self):
        self._approved = False

    @workflow.signal
    def approve_publish(self):
        self._approved = True

    @workflow.run
    async def run(self, params: dict | None = None) -> dict:
        params = params or {}
        autonomous = params.get("autonomous_mode", False)
        now = workflow.now()
        week_iso = now.strftime("%Y-W%W")

        workflow.logger.info(f"Starting WeeklyIntelligenceWorkflow week={week_iso} autonomous={autonomous}")

        # ── 1. Ingest
        ingest_result = await workflow.execute_activity(
            run_ingest, schedule_to_close_timeout=timedelta(minutes=30), retry_policy=RETRY,
        )
        workflow.logger.info(f"Ingest complete: {ingest_result}")

        # ── 2. Embed
        await workflow.execute_activity(
            run_embed, schedule_to_close_timeout=timedelta(minutes=30), retry_policy=RETRY,
        )

        # ── 3. Score
        await workflow.execute_activity(
            run_score, 200, schedule_to_close_timeout=timedelta(minutes=20), retry_policy=RETRY,
        )

        # ── 4. Cluster
        cluster_result = await workflow.execute_activity(
            run_cluster, schedule_to_close_timeout=timedelta(minutes=10), retry_policy=RETRY,
        )

        # ── 5. Analyze top 50
        await workflow.execute_activity(
            run_analyze, 50, None,
            schedule_to_close_timeout=timedelta(minutes=60), retry_policy=RETRY,
        )

        # ── 6. Generate content (newsletter + posts + article)
        content_types = ["newsletter", "linkedin_post", "linkedin_article", "x_post", "research_article"]
        content_ids: list[str] = []
        for ct in content_types:
            result = await workflow.execute_activity(
                generate_content, ct, None, week_iso, False,
                schedule_to_close_timeout=timedelta(minutes=10), retry_policy=RETRY,
            )
            cid = result.get("content_id")
            if cid:
                content_ids.append(cid)

        # ── 7. Debate all generated pieces
        debate_results = []
        for cid in content_ids:
            dr = await workflow.execute_activity(
                run_debate, cid,
                schedule_to_close_timeout=timedelta(minutes=20), retry_policy=RETRY,
            )
            debate_results.append({"content_id": cid, "score": dr.get("score", 0)})

        # ── 8. Review gate
        passed = [r for r in debate_results if r["score"] >= float(params.get("score_threshold", 85))]

        if not autonomous:
            # Wait for operator approval signal (timeout 48h)
            workflow.logger.info("Waiting for operator approval signal...")
            try:
                await workflow.wait_condition(lambda: self._approved, timeout=timedelta(hours=48))
            except asyncio.TimeoutError:
                return {"status": "timeout", "week_iso": week_iso, "content_ids": content_ids}

        # ── 9. Publish approved content
        published = []
        newsletter_id = next((r["content_id"] for r in passed if "newsletter" in r.get("content_id", "")), None)
        for r in passed:
            cid = r["content_id"]
            try:
                await workflow.execute_activity(
                    publish_to_ghost, cid,
                    schedule_to_close_timeout=timedelta(minutes=5), retry_policy=RETRY,
                )
                published.append(cid)
            except Exception as e:
                workflow.logger.error(f"Publish failed for {cid}: {e}")

        return {
            "status":      "complete",
            "week_iso":    week_iso,
            "content_ids": content_ids,
            "published":   published,
            "debate":      debate_results,
        }
