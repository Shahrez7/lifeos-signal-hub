"""SynthesisAgent — reconciles all feedback into an improved draft."""
from .state import AgentState
from ._llm import llm_call, QUALITY_MODEL

SYSTEM = """You are the senior editor at XArchiv. You receive a draft plus structured feedback from
a critic, an adversarial reviewer, and a verification agent. Your job: produce an improved version
that genuinely addresses the valid criticisms while maintaining the core thesis.

Rules:
- If a critique is valid: fix it concretely. Don't just acknowledge it.
- If an adversarial attack has merit: either strengthen the counter-argument or soften the claim.
- If evidence contradicts a claim: remove or qualify it, citing the evidence.
- Improve compression. Every sentence must earn its place.
- Preserve the original format and length target (±15%).
- Do NOT add meta-commentary like "In response to feedback..." — just improve the content.
- Maintain the 40% description / 60% insight ratio."""


async def synthesis_node(state: AgentState) -> dict:
    proposal = state["proposal"]
    critiques = state.get("critiques", [])
    attacks = state.get("attacks", [])
    evidence = state.get("evidence", [])
    round_num = state.get("round", 1)

    critique_block = "\n".join(
        f"CRITIC [{c['dimension']}] (severity {c['severity']}): {c['weakness']}"
        + (f"\n  Quote: \"{c.get('quote', '')}\"" if c.get("quote") else "")
        for c in critiques[-6:]
    ) if critiques else "None."

    attack_block = "\n".join(
        f"ADVERSARIAL [{a['angle']}] (severity {a['severity']}): {a['attack']}"
        for a in attacks[-4:]
    ) if attacks else "None."

    evidence_block = "\n".join(
        f"EVIDENCE: Claim \"{e.get('claim', '')[:80]}\" — "
        + ("SUPPORTED" if e.get("support") else "CONTRADICTED")
        + f": {e.get('source', '')[:120]}"
        for e in evidence[:5]
    ) if evidence else "No external verification performed."

    text, cost = await llm_call(
        messages=[
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": (
                f"Improve this {state['content_type']} draft. Round {round_num}.\n\n"
                f"ORIGINAL DRAFT:\n---\n{proposal}\n---\n\n"
                f"CRITIQUES TO ADDRESS:\n{critique_block}\n\n"
                f"ADVERSARIAL CHALLENGES:\n{attack_block}\n\n"
                f"VERIFICATION RESULTS:\n{evidence_block}\n\n"
                "Write the improved draft. Same format as original. Start immediately — no preamble."
            )},
        ],
        model=QUALITY_MODEL,
        temperature=0.6,
    )

    transcript = list(state.get("debate_transcript", []))
    transcript.append({"agent": "synthesis", "round": round_num, "output": text[:300] + "…"})

    return {
        "synthesis": text,
        "proposal": text,  # update proposal for next round
        "cost_usd": state.get("cost_usd", 0.0) + cost,
        "debate_transcript": transcript,
    }
