from temporalio import activity
import httpx
import os

SYNTHESIS_URL = os.environ.get("SYNTHESIS_WORKER_URL", "http://synthesis-worker:8001")
INTERNAL_KEY  = os.environ.get("INTERNAL_API_KEY", "")
APP_URL       = os.environ.get("APP_URL", "http://localhost:3000")


@activity.defn
async def run_ingest() -> dict:
    async with httpx.AsyncClient(timeout=300) as client:
        resp = await client.post(
            f"{APP_URL}/api/internal/ingest",
            headers={"x-internal-key": INTERNAL_KEY},
            json={},
        )
        resp.raise_for_status()
        return resp.json()


@activity.defn
async def run_embed(signal_ids: list[str] | None = None) -> dict:
    async with httpx.AsyncClient(timeout=300) as client:
        resp = await client.post(
            f"{SYNTHESIS_URL}/embed",
            json={"signal_ids": signal_ids or []},
        )
        resp.raise_for_status()
        return resp.json()


@activity.defn
async def run_score(limit: int = 200) -> dict:
    async with httpx.AsyncClient(timeout=300) as client:
        resp = await client.post(
            f"{APP_URL}/api/internal/score",
            headers={"x-internal-key": INTERNAL_KEY},
            json={"limit": limit},
        )
        resp.raise_for_status()
        return resp.json()
