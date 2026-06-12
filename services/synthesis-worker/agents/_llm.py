"""Shared async LLM utility — calls LiteLLM gateway directly via httpx."""
import os
import httpx

LITELLM_URL  = os.environ.get("AI_GATEWAY_URL",  "http://litellm:4000")
LITELLM_KEY  = os.environ.get("LITELLM_API_KEY", "sk-lifeos-internal")
DEBATE_MODEL = os.environ.get("DEBATE_MODEL",    "gpt-4o-mini")
QUALITY_MODEL = os.environ.get("QUALITY_MODEL",  "gpt-4o")


async def llm_call(
    messages: list,
    model: str | None = None,
    temperature: float = 0.7,
    json_mode: bool = False,
) -> tuple[str, float]:
    """Returns (text, cost_usd)."""
    payload: dict = {
        "model": model or DEBATE_MODEL,
        "messages": messages,
        "temperature": temperature,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(
            f"{LITELLM_URL}/v1/chat/completions",
            headers={"Authorization": f"Bearer {LITELLM_KEY}"},
            json=payload,
        )
        resp.raise_for_status()
        data = resp.json()

    text = data["choices"][0]["message"]["content"]
    cost = float(data.get("response_cost") or 0.0)
    return text, cost


def llm_call_sync(messages: list, model: str | None = None, temperature: float = 0.7) -> tuple[str, float]:
    """Sync version for use inside CrewAI tools."""
    import httpx as _httpx
    payload = {
        "model": model or DEBATE_MODEL,
        "messages": messages,
        "temperature": temperature,
    }
    resp = _httpx.post(
        f"{LITELLM_URL}/v1/chat/completions",
        headers={"Authorization": f"Bearer {LITELLM_KEY}"},
        json=payload,
        timeout=120,
    )
    resp.raise_for_status()
    data = resp.json()
    return data["choices"][0]["message"]["content"], float(data.get("response_cost") or 0.0)
