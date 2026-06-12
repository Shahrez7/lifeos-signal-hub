from typing import TypedDict, List, Dict, Any


class AgentState(TypedDict):
    # Core content
    proposal: str           # current draft (mutated each round)
    content_type: str
    content_id: str
    signals: List[Dict[str, Any]]

    # Agent outputs
    critiques: List[Dict[str, Any]]     # [{dimension, weakness, severity}]
    attacks: List[Dict[str, Any]]       # [{angle, attack, severity}]
    evidence: List[Dict[str, Any]]      # [{claim, support, contradicts, source}]
    synthesis: str                      # synthesised improved draft

    # Quality tracking
    score: float
    subscores: Dict[str, float]         # clarity, novelty, accuracy, strategic_value
    score_rationale: str

    # Loop control
    round: int
    max_rounds: int
    score_threshold: float
    content_mode: str                   # "full" | "light"

    # Observability
    cost_usd: float
    debate_transcript: List[Dict[str, Any]]
