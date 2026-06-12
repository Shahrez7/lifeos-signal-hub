"""LangGraph debate graph — StateGraph with conditional edges and Redis/Memory checkpointing."""
import os
import time
from typing import Literal
from langgraph.graph import StateGraph, END
from .state import AgentState
from .critic import critic_node
from .adversarial import adversarial_node
from .verification import verification_node
from .synthesis import synthesis_node
from .scoring import scoring_node
from .supervisor import route_after_critic, route_after_scoring, get_content_mode

SCORE_THRESHOLD = float(os.environ.get("DEBATE_SCORE_THRESHOLD", "85"))
MAX_ROUNDS      = int(os.environ.get("DEBATE_MAX_ROUNDS", "3"))
REDIS_URL       = os.environ.get("LANGGRAPH_REDIS_URL", os.environ.get("REDIS_URL", "redis://redis:6379/1"))


def _build_graph(checkpointer):
    g = StateGraph(AgentState)

    g.add_node("critic",       critic_node)
    g.add_node("adversarial",  adversarial_node)
    g.add_node("verification", verification_node)
    g.add_node("synthesizer",  synthesis_node)
    g.add_node("scoring",      scoring_node)

    g.set_entry_point("critic")

    # After critic: light types skip to synthesizer, full types go through adversarial
    g.add_conditional_edges(
        "critic",
        route_after_critic,
        {"adversarial": "adversarial", "synthesizer": "synthesizer"},
    )
    g.add_edge("adversarial", "verification")
    g.add_edge("verification", "synthesizer")
    g.add_edge("synthesizer", "scoring")

    # After scoring: loop or end
    g.add_conditional_edges(
        "scoring",
        route_after_scoring,
        {"continue": "critic", "done": END},
    )

    return g.compile(checkpointer=checkpointer)


def _get_checkpointer():
    try:
        from langgraph.checkpoint.redis.aio import AsyncRedisSaver
        return AsyncRedisSaver.from_conn_string(REDIS_URL)
    except Exception:
        try:
            from langgraph.checkpoint.redis import RedisSaver
            return RedisSaver.from_conn_string(REDIS_URL)
        except Exception:
            from langgraph.checkpoint.memory import MemorySaver
            return MemorySaver()


_graph = None

def get_graph():
    global _graph
    if _graph is None:
        _graph = _build_graph(_get_checkpointer())
    return _graph


async def run_debate(
    content_id: str,
    body: str,
    content_type: str,
    signals: list | None = None,
) -> dict:
    """Run the full debate loop. Returns {final_body, score, subscores, cost_usd, transcript}."""
    graph = get_graph()
    mode = get_content_mode(content_type)

    initial_state: AgentState = {
        "proposal":          body,
        "content_type":      content_type,
        "content_id":        content_id,
        "signals":           signals or [],
        "critiques":         [],
        "attacks":           [],
        "evidence":          [],
        "synthesis":         "",
        "score":             0.0,
        "subscores":         {},
        "score_rationale":   "",
        "round":             0,
        "max_rounds":        MAX_ROUNDS,
        "score_threshold":   SCORE_THRESHOLD,
        "content_mode":      mode,
        "cost_usd":          0.0,
        "debate_transcript": [],
    }

    config = {"configurable": {"thread_id": content_id}}

    try:
        final_state = await graph.ainvoke(initial_state, config=config)
    except Exception as e:
        # Debate failure is non-fatal — return original body
        return {
            "final_body": body,
            "score":      0.0,
            "subscores":  {},
            "cost_usd":   0.0,
            "transcript": [],
            "error":      str(e),
        }

    return {
        "final_body": final_state.get("synthesis") or body,
        "score":      final_state.get("score", 0.0),
        "subscores":  final_state.get("subscores", {}),
        "cost_usd":   final_state.get("cost_usd", 0.0),
        "transcript": final_state.get("debate_transcript", []),
        "rounds":     final_state.get("round", 1),
    }
