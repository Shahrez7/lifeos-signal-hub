from temporalio import activity
import httpx
import os

SYNTHESIS_URL = os.environ.get("SYNTHESIS_WORKER_URL", "http://synthesis-worker:8001")


@activity.defn
async def run_cluster() -> dict:
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(f"{SYNTHESIS_URL}/cluster", json={})
        resp.raise_for_status()
        return resp.json()
