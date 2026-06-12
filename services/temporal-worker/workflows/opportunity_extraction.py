"""OpportunityExtractionWorkflow — extract startup opportunities from recent signals."""
from datetime import timedelta
from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    from activities.generate import generate_content

RETRY = RetryPolicy(maximum_attempts=3, initial_interval=timedelta(seconds=10))


@workflow.defn(name="OpportunityExtractionWorkflow")
class OpportunityExtractionWorkflow:
    @workflow.run
    async def run(self, params: dict | None = None) -> dict:
        week_iso = workflow.now().strftime("%Y-W%W")
        workflow.logger.info(f"OpportunityExtractionWorkflow week={week_iso}")
        # Triggered by synthesis-worker /opportunity-extract endpoint
        return {"status": "triggered", "week_iso": week_iso}
