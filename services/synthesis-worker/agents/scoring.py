"""ScoringAgent — scores the synthesis on 4 dimensions, 0–100 each."""
import json
from .state import AgentState
from ._llm import llm_call, QUALITY_MODEL

SYSTEM = """You are a quality evaluator for XArchiv, a premium AI intelligence publication.
Score content on 4 dimensions, each 0–100:

- clarity (25%): Is the thesis clear? Is the structure tight? Are claims compressed well?
- novelty (25%): Does this say something non-obvious? Does it advance the conversation?
- accuracy (25%): Are claims traceable to real signals? No hallucinations or unsupported assertions?
- strategic_value (25%): Would a serious founder, operator, or investor find this actionable?

Composite score = weighted average. Be calibrated: 90+ is exceptional, 70–89 is solid, <70 needs work."""


async def scoring_node(state: AgentState) -> dict:
    synthesis = state.get("synthesis") or state["proposal"]
    round_num = state.get("round", 1)

    text, cost = await llm_call(
        messages=[
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": (
                f"Score this {state['content_type']} content (Round {round_num} synthesis):\n\n"
                f"---\n{synthesis}\n---\n\n"
                "Return JSON: {\n"
                "  \"scores\": {\"clarity\": int, \"novelty\": int, \"accuracy\": int, \"strategic_value\": int},\n"
                "  \"composite\": float,\n"
                "  \"rationale\": str\n"
                "}"
            )},
        ],
        model=QUALITY_MODEL,
        json_mode=True,
    )

    try:
        data = json.loads(text)
        subscores = data.get("scores", {})
        composite = float(data.get("composite", 0.0))
        rationale = data.get("rationale", "")
        # Recompute composite if LLM drifted
        if subscores:
            vals = [subscores.get(k, 0) for k in ["clarity", "novelty", "accuracy", "strategic_value"]]
            composite = sum(vals) / len(vals)
    except Exception:
        subscores = {}
        composite = 0.0
        rationale = text[:300]

    transcript = list(state.get("debate_transcript", []))
    transcript.append({
        "agent": "scoring",
        "round": round_num,
        "output": {"composite": composite, "subscores": subscores, "rationale": rationale},
    })

    return {
        "score": composite,
        "subscores": subscores,
        "score_rationale": rationale,
        "cost_usd": state.get("cost_usd", 0.0) + cost,
        "debate_transcript": transcript,
    }
