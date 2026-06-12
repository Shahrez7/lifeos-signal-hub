"""Temporal worker — registers all workflows and activities."""
import asyncio
import logging
import os

from temporalio.client import Client
from temporalio.worker import Worker
from temporalio.api.workflowservice.v1 import RegisterNamespaceRequest
from google.protobuf.duration_pb2 import Duration

from workflows.weekly_intelligence    import WeeklyIntelligenceWorkflow
from workflows.trend_prediction       import TrendPredictionWorkflow
from workflows.opportunity_extraction import OpportunityExtractionWorkflow

from activities.ingest   import run_ingest, run_embed, run_score
from activities.cluster  import run_cluster
from activities.analyze  import run_analyze
from activities.generate import generate_content
from activities.debate   import run_debate
from activities.publish  import publish_to_ghost, publish_to_listmonk

TEMPORAL_HOST  = os.environ.get("TEMPORAL_HOST",      "temporal:7233")
NAMESPACE      = os.environ.get("TEMPORAL_NAMESPACE",  "lifeos")
TASK_QUEUE     = os.environ.get("TEMPORAL_TASK_QUEUE", "lifeos-main")

logging.basicConfig(level=logging.INFO)


async def ensure_namespace(client: Client, namespace: str) -> None:
    """Create namespace if it doesn't exist yet."""
    try:
        await client.service_client.workflow_service.register_namespace(
            RegisterNamespaceRequest(
                namespace=namespace,
                workflow_execution_retention_period=Duration(seconds=86400 * 7),
            )
        )
        logging.info(f"Created namespace: {namespace}")
    except Exception as e:
        msg = str(e).lower()
        if "already exist" in msg or "already registered" in msg:
            logging.info(f"Namespace '{namespace}' already exists")
        else:
            raise


async def connect_with_retry(host: str, retries: int = 20, delay: float = 5.0) -> Client:
    """Connect to Temporal, retrying until the server is ready."""
    for attempt in range(1, retries + 1):
        try:
            client = await Client.connect(host, namespace="default")
            logging.info(f"Connected to Temporal at {host} (attempt {attempt})")
            return client
        except Exception as e:
            if attempt == retries:
                raise
            logging.warning(f"Temporal not ready (attempt {attempt}/{retries}): {e}. Retrying in {delay}s…")
            await asyncio.sleep(delay)
    raise RuntimeError("Failed to connect to Temporal after retries")


async def main():
    # Connect to default namespace first (always exists), then ensure our namespace
    client = await connect_with_retry(TEMPORAL_HOST)
    await ensure_namespace(client, NAMESPACE)

    # Reconnect with the target namespace
    client = await Client.connect(TEMPORAL_HOST, namespace=NAMESPACE)

    worker = Worker(
        client,
        task_queue=TASK_QUEUE,
        workflows=[
            WeeklyIntelligenceWorkflow,
            TrendPredictionWorkflow,
            OpportunityExtractionWorkflow,
        ],
        activities=[
            run_ingest, run_embed, run_score,
            run_cluster,
            run_analyze,
            generate_content,
            run_debate,
            publish_to_ghost, publish_to_listmonk,
        ],
    )

    logging.info(f"Starting Temporal worker — host={TEMPORAL_HOST} namespace={NAMESPACE} queue={TASK_QUEUE}")
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
