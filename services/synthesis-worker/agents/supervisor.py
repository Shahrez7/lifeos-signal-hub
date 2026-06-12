"""Routing logic — pure functions, no LLM calls."""
import os
from .state import AgentState

SCORE_THRESHOLD = float(os.environ.get("DEBATE_SCORE_THRESHOLD", "85"))
MAX_ROUNDS = int(os.environ.get("DEBATE_MAX_ROUNDS", "3"))

LIGHT_TYPES = {"linkedin_post", "x_post"}
FULL_TYPES  = {"newsletter", "research_article", "linkedin_article"}


def route_after_critic(state: AgentState) -> str:
    if state.get("content_mode") == "light":
        return "synthesizer"
    return "adversarial"


def route_after_scoring(state: AgentState) -> str:
    score = state.get("score", 0.0)
    round_num = state.get("round", 1)
    max_r = state.get("max_rounds", MAX_ROUNDS)
    threshold = state.get("score_threshold", SCORE_THRESHOLD)

    if score >= threshold or round_num >= max_r:
        return "done"
    return "continue"


def get_content_mode(content_type: str) -> str:
    return "light" if content_type in LIGHT_TYPES else "full"
