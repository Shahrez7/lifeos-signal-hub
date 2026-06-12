from temporalio import activity
import httpx
import os

SYNTHESIS_URL = os.environ.get("SYNTHESIS_WORKER_URL", "http://synthesis-worker:8001")


@activity.defn
async def generate_content(content_type: str, signal_ids: list[str] | None = None,
                            week_iso: str | None = None, debate_enabled: bool = False) -> dict:
    async with httpx.AsyncClient(timeout=300) as client:
        resp = await client.post(
            f"{SYNTHESIS_URL}/generate",
            json={
                "content_type":   content_type,
                "signal_ids":     signal_ids,
                "week_iso":       week_iso,
                "debate_enabled": debate_enabled,
            },
        )
        resp.raise_for_status()
        return resp.json()
