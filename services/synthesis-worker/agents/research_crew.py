"""CrewAI research crew — semantic + full-text evidence retrieval for VerificationAgent."""
import json
import os
import httpx
from crewai import Agent, Task, Crew, Process, LLM
from crewai.tools import BaseTool
from pydantic import BaseModel

LITELLM_URL   = os.environ.get("AI_GATEWAY_URL",   "http://litellm:4000")
LITELLM_KEY   = os.environ.get("LITELLM_API_KEY",  "sk-lifeos-internal")
QDRANT_URL    = os.environ.get("QDRANT_URL",        "http://qdrant:6333")
MEILI_URL     = os.environ.get("MEILISEARCH_URL",   "http://meilisearch:7700")
MEILI_KEY     = os.environ.get("MEILISEARCH_MASTER_KEY", "lifeos-meilisearch-dev")
EMBED_MODEL   = os.environ.get("EMBEDDING_MODEL",  "text-embedding-3-small")
COLLECTION    = os.environ.get("QDRANT_COLLECTION", "signals")
CREWAI_MODEL  = os.environ.get("CREWAI_MODEL",     "gpt-4o-mini")

crewai_llm = LLM(
    model=CREWAI_MODEL,
    api_base=f"{LITELLM_URL}/v1",
    api_key=LITELLM_KEY,
)


# ── Tools ──────────────────────────────────────────────────────────────────────

class QdrantSearchInput(BaseModel):
    query: str

class QdrantSearchTool(BaseTool):
    name: str = "semantic_search"
    description: str = "Searches the signal corpus semantically. Use for finding related signals by meaning."
    args_schema: type[BaseModel] = QdrantSearchInput

    def _run(self, query: str) -> str:
        try:
            # Embed the query
            embed_resp = httpx.post(
                f"{LITELLM_URL}/v1/embeddings",
                headers={"Authorization": f"Bearer {LITELLM_KEY}"},
                json={"model": EMBED_MODEL, "input": query},
                timeout=30,
            )
            embed_resp.raise_for_status()
            vector = embed_resp.json()["data"][0]["embedding"]

            # Search Qdrant
            search_resp = httpx.post(
                f"{QDRANT_URL}/collections/{COLLECTION}/points/search",
                json={"vector": vector, "limit": 5, "with_payload": True},
                timeout=30,
            )
            search_resp.raise_for_status()
            hits = search_resp.json().get("result", [])
            results = [
                f"[score={h['score']:.2f}] {h['payload'].get('title', '')} — {h['payload'].get('summary', '')[:150]}"
                for h in hits
            ]
            return "\n".join(results) if results else "No semantic matches found."
        except Exception as e:
            return f"Semantic search failed: {e}"


class MeilisearchInput(BaseModel):
    query: str

class MeilisearchSearchTool(BaseTool):
    name: str = "fulltext_search"
    description: str = "Full-text searches the signal archive. Use for exact claim or keyword verification."
    args_schema: type[BaseModel] = MeilisearchInput

    def _run(self, query: str) -> str:
        try:
            resp = httpx.post(
                f"{MEILI_URL}/indexes/signals/search",
                headers={"Authorization": f"Bearer {MEILI_KEY}"},
                json={"q": query, "limit": 5, "attributesToRetrieve": ["title", "summary", "category"]},
                timeout=20,
            )
            resp.raise_for_status()
            hits = resp.json().get("hits", [])
            results = [
                f"{h.get('title', '')} — {h.get('summary', '')[:150]}"
                for h in hits
            ]
            return "\n".join(results) if results else "No full-text matches found."
        except Exception as e:
            return f"Full-text search failed: {e}"


# ── Crew ───────────────────────────────────────────────────────────────────────

def run_research_crew(proposal: str, signals: list) -> list[dict]:
    """Sync entry point called from VerificationAgent via run_in_executor."""
    signal_summary = "\n".join(
        f"[{i+1}] {s['title']}" for i, s in enumerate(signals[:8])
    )

    qdrant_tool   = QdrantSearchTool()
    meili_tool    = MeilisearchSearchTool()

    research_agent = Agent(
        role="Signal Researcher",
        goal="Find signals that support or contradict the key claims in the draft content",
        backstory="You have deep access to a curated AI signal corpus. You surface relevant evidence efficiently.",
        tools=[qdrant_tool],
        llm=crewai_llm,
        verbose=False,
        max_iter=3,
    )

    fact_agent = Agent(
        role="Fact Checker",
        goal="Verify specific factual claims against the archived signal corpus",
        backstory="You specialise in identifying when content overstates, fabricates, or misattributes claims.",
        tools=[meili_tool],
        llm=crewai_llm,
        verbose=False,
        max_iter=3,
    )

    research_task = Task(
        description=(
            f"Search the signal corpus for evidence related to the main claims in this draft:\n\n"
            f"{proposal[:600]}\n\n"
            f"Available signals for context:\n{signal_summary}\n\n"
            "Find 3–5 signals that either strongly support or contradict the thesis. "
            "Return each as: CLAIM | SUPPORT/CONTRADICT | evidence snippet | source title"
        ),
        expected_output="List of claim verifications in CLAIM | SUPPORT/CONTRADICT | evidence | source format",
        agent=research_agent,
    )

    fact_task = Task(
        description=(
            "Based on the research findings, identify the 2–3 most critical factual claims "
            "in the draft that are either unverified or potentially wrong. "
            "Use fulltext_search to cross-check each claim. "
            "Return: VERIFIED/UNVERIFIED/CONTRADICTED for each with evidence."
        ),
        expected_output="Fact-check results: VERIFIED/UNVERIFIED/CONTRADICTED with evidence for each claim",
        agent=fact_agent,
        context=[research_task],
    )

    crew = Crew(
        agents=[research_agent, fact_agent],
        tasks=[research_task, fact_task],
        process=Process.sequential,
        verbose=False,
    )

    try:
        result = crew.kickoff()
        raw = str(result)
        # Parse into structured evidence list
        evidence = []
        for line in raw.split("\n"):
            parts = [p.strip() for p in line.split("|")]
            if len(parts) >= 3:
                evidence.append({
                    "claim":      parts[0][:200],
                    "support":    "SUPPORT" in parts[1].upper() or "VERIFIED" in parts[1].upper(),
                    "contradicts": "CONTRADICT" in parts[1].upper(),
                    "source":     parts[2][:200] if len(parts) > 2 else "",
                })
        return evidence[:6] if evidence else [{"claim": "N/A", "support": True, "contradicts": False, "source": raw[:300]}]
    except Exception as e:
        return [{"claim": "research_crew_error", "support": False, "contradicts": False, "source": str(e)[:200]}]
