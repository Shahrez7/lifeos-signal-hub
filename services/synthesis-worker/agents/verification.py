"""VerificationAgent — runs CrewAI research crew to cross-check factual claims."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from .state import AgentState
from .research_crew import run_research_crew


async def verification_node(state: AgentState) -> dict:
    proposal = state["proposal"]
    signals  = state.get("signals", [])
    round_num = state.get("round", 1)

    loop = asyncio.get_running_loop()
    with ThreadPoolExecutor(max_workers=1) as pool:
        evidence = await loop.run_in_executor(
            pool, run_research_crew, proposal, signals
        )

    transcript = list(state.get("debate_transcript", []))
    transcript.append({"agent": "verification", "round": round_num, "output": evidence})

    return {
        "evidence": evidence,
        "debate_transcript": transcript,
    }
