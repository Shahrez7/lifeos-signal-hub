"""CriticAgent — finds weaknesses, unsupported claims, missing angles."""
import json
from .state import AgentState
from ._llm import llm_call, DEBATE_MODEL

SYSTEM = """You are a rigorous editorial critic for XArchiv, a premium AI intelligence service.
Your job: identify genuine weaknesses in a piece of content — not nitpicks, but structural failures.

Focus on:
- Unsupported or hallucinated claims (no source backing)
- Overgeneralizations that collapse important nuance
- Missing critical angles or stakeholders
- Weak thesis or buried lede
- Descriptive padding that adds no strategic value
- False balance or unearned hedging

Be specific. Reference exact phrases. Score severity 1–3 (1=minor, 2=significant, 3=critical)."""


async def critic_node(state: AgentState) -> dict:
    proposal = state["proposal"]
    signals = state.get("signals", [])
    round_num = state.get("round", 0) + 1

    signal_refs = "\n".join(
        f"[{i+1}] {s['title']} — {s['summary'][:120]}"
        for i, s in enumerate(signals[:10])
    )

    prior_critique = ""
    if state.get("critiques") and round_num > 1:
        last = state["critiques"][-3:]
        prior_critique = "\nPrior critiques already addressed (do not repeat):\n" + "\n".join(
            f"- [{c['dimension']}] {c['weakness']}" for c in last
        )

    text, cost = await llm_call(
        messages=[
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": (
                f"Round {round_num} critique of this {state['content_type']} draft:\n\n"
                f"---\n{proposal}\n---\n\n"
                f"Available source signals:\n{signal_refs}\n"
                f"{prior_critique}\n\n"
                "Return JSON: {\"critiques\": [{\"dimension\": str, \"weakness\": str, \"severity\": 1|2|3, \"quote\": str}]}\n"
                "Max 5 critiques. Prioritise severity 3 first."
            )},
        ],
        model=DEBATE_MODEL,
        json_mode=True,
    )

    try:
        data = json.loads(text)
        new_critiques = data.get("critiques", [])
    except Exception:
        new_critiques = [{"dimension": "parse_error", "weakness": text[:200], "severity": 1, "quote": ""}]

    existing = list(state.get("critiques", []))
    existing.extend(new_critiques)

    transcript = list(state.get("debate_transcript", []))
    transcript.append({"agent": "critic", "round": round_num, "output": new_critiques})

    return {
        "critiques": existing,
        "round": round_num,
        "cost_usd": state.get("cost_usd", 0.0) + cost,
        "debate_transcript": transcript,
    }
