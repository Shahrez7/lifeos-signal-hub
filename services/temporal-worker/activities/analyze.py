from temporalio import activity
import httpx
import os

SYNTHESIS_URL = os.environ.get("SYNTHESIS_WORKER_URL", "http://synthesis-worker:8001")


@activity.defn
async def run_analyze(limit: int = 50, signal_ids: list[str] | None = None) -> dict:
    async with httpx.AsyncClient(timeout=600) as client:
        resp = await client.post(
            f"{SYNTHESIS_URL}/analyze",
            json={"limit": limit, "signal_ids": signal_ids or []},
        )
        resp.raise_for_status()
        return resp.json()
