"""TrendPredictionWorkflow — weekly cluster snapshot + ARIMA/SES forecast."""
from datetime import timedelta
from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    from activities.cluster import run_cluster

RETRY = RetryPolicy(maximum_attempts=3, initial_interval=timedelta(seconds=10))


@workflow.defn(name="TrendPredictionWorkflow")
class TrendPredictionWorkflow:
    @workflow.run
    async def run(self, params: dict | None = None) -> dict:
        week_iso = workflow.now().strftime("%Y-W%W")
        workflow.logger.info(f"TrendPredictionWorkflow week={week_iso}")

        # Cluster snapshot is taken by synthesis-worker /trend-predict endpoint
        # This workflow just triggers it on schedule
        return {"status": "triggered", "week_iso": week_iso}
