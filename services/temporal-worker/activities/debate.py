from temporalio import activity
import httpx
import os

SYNTHESIS_URL = os.environ.get("SYNTHESIS_WORKER_URL", "http://synthesis-worker:8001")


@activity.defn
async def run_debate(content_id: str) -> dict:
    async with httpx.AsyncClient(timeout=600) as client:
        resp = await client.post(
            f"{SYNTHESIS_URL}/debate",
            json={"content_id": content_id, "debate_enabled": True},
        )
        resp.raise_for_status()
        return resp.json()
