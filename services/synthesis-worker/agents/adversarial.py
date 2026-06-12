"""AdversarialAgent — attacks the thesis from opposing positions."""
import json
import os
from .state import AgentState
from ._llm import llm_call, DEBATE_MODEL

ADVERSARIAL_INTENSITY = float(os.environ.get("ADVERSARIAL_INTENSITY", "0.7"))

SYSTEM = """You are a devil's advocate analyst. Your job is to attack the thesis of a piece of content
as aggressively as warranted by the evidence — not to be contrarian for its own sake, but to surface
genuine blind spots that would embarrass a serious publication.

Attack vectors:
- What does the author assume that could easily be false?
- What evidence contradicts the main thesis?
- Who is harmed or disadvantaged by the framing?
- What market dynamic or technical constraint makes the prediction unlikely?
- What is the author missing that an insider would catch immediately?

Intensity {intensity}/1.0 — calibrate aggression accordingly. At 0.7, be blunt but fair."""


async def adversarial_node(state: AgentState) -> dict:
    proposal = state["proposal"]
    critiques = state.get("critiques", [])
    round_num = state.get("round", 1)

    critique_summary = "\n".join(
        f"- [{c['dimension']}] {c['weakness']}" for c in critiques[-5:]
    ) if critiques else "None yet."

    text, cost = await llm_call(
        messages=[
            {"role": "system", "content": SYSTEM.format(intensity=ADVERSARIAL_INTENSITY)},
            {"role": "user", "content": (
                f"Attack this {state['content_type']} draft. Round {round_num}.\n\n"
                f"---\n{proposal}\n---\n\n"
                f"Critic already flagged:\n{critique_summary}\n\n"
                "Find angles the critic MISSED. Attack the thesis, assumptions, and framing.\n\n"
                "Return JSON: {\"attacks\": [{\"angle\": str, \"attack\": str, \"severity\": 1|2|3}]}\n"
                "Max 4 attacks. Focus on severity 2–3."
            )},
        ],
        model=DEBATE_MODEL,
        json_mode=True,
    )

    try:
        data = json.loads(text)
        new_attacks = data.get("attacks", [])
    except Exception:
        new_attacks = [{"angle": "parse_error", "attack": text[:200], "severity": 1}]

    existing = list(state.get("attacks", []))
    existing.extend(new_attacks)

    transcript = list(state.get("debate_transcript", []))
    transcript.append({"agent": "adversarial", "round": round_num, "output": new_attacks})

    return {
        "attacks": existing,
        "cost_usd": state.get("cost_usd", 0.0) + cost,
        "debate_transcript": transcript,
    }
