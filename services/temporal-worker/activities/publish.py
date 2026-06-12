from temporalio import activity
import httpx
import os

SYNTHESIS_URL = os.environ.get("SYNTHESIS_WORKER_URL", "http://synthesis-worker:8001")


@activity.defn
async def publish_to_ghost(content_id: str) -> dict:
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(
            f"{SYNTHESIS_URL}/publish",
            json={"content_id": content_id, "target": "ghost"},
        )
        resp.raise_for_status()
        return resp.json()


@activity.defn
async def publish_to_listmonk(content_id: str, list_id: int = 1) -> dict:
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(
            f"{SYNTHESIS_URL}/publish",
            json={"content_id": content_id, "target": "listmonk", "list_id": list_id},
        )
        resp.raise_for_status()
        return resp.json()
