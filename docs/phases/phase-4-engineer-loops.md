# Phase 4 — LifeOS Engineer Loops

## Goal

Implement the full 7-layer agent architecture with a debate loop. Every significant content output passes through: proposal → critique → adversarial review → verification → synthesis → scoring before publication. Introduce LangGraph as the orchestration framework and CrewAI for the research sub-crew.

## Prerequisites

- Phase 3 complete: content pipeline operational, prompts in `/packages/prompts/`
- LangGraph installed in synthesis-worker Python environment
- Redis operational (already running from Phase 1 — used for LangGraph checkpointing)
- A capable frontier model available via LiteLLM for debate/adversarial agents (Gemini 2.5 Pro or Claude Sonnet)

## Architecture Decisions

### LangGraph for Debate Loop, CrewAI for Research

**LangGraph** is used for the debate flow because:
- Graph-based state machine — correct mental model for deterministic debate workflows
- Each node is a pure function `(state) → state_update` — testable and observable
- Conditional edges: route to adversarial critique only when needed
- State checkpointed to Redis — workflows survive restarts

**CrewAI** is used for the research sub-crew (inside VerificationAgent) because:
- Role-based multi-agent is better suited for open-ended research tasks
- ResearchAgent, FactAgent, ContextAgent are natural roles for evidence retrieval

Keep them separate. Do not nest a CrewAI crew inside a LangGraph node until both are individually stable.

**AutoGen** is deferred to Phase 5 (dynamic open-ended research).

### Debate Loop Agents

```
ProposalAgent → CritiqueAgent → AdversarialAgent → VerificationAgent → SynthesisAgent → ScoringAgent
```

Implemented as a LangGraph `StateGraph` with typed state:

```python
class AgentState(TypedDict):
    proposal: str
    critiques: list[dict]
    adversarial_attacks: list[dict]
    verification_results: list[dict]
    synthesis: str
    score: float
    round: int          # current debate round (max 3)
    content_id: str
    content_type: str
```

### When the Debate Loop Triggers

Not every generation needs full debate. Gate by content type and score:

| Content Type | Debate Level |
|---|---|
| Newsletter | Full debate (all 6 agents, up to 3 rounds) |
| Research Article | Full debate |
| LinkedIn Article | Full debate |
| LinkedIn Post | Light review (Critic + Synthesis only) |

Additionally: if the initial ScoringAgent score is ≥ 85, skip the adversarial round.

Operator override: dashboard toggle to force or skip debate per content item.

### State Storage: Redis (active) + PostgreSQL (audit)

- **Redis**: LangGraph transient checkpoint state for in-progress workflows
- **PostgreSQL `agent_runs`**: completed run audit logs with full debate transcript

### Agent Prompts

Stored in `/packages/prompts/agents/` as TypeScript files (for versioning via git). Ported to Python string constants inside each agent module for use in synthesis-worker.

Agent personalities:
- **Supervisor**: routes tasks, sets quality thresholds, decides round continuation
- **Critic**: identifies weaknesses, overgeneralizations, missing context, unsupported claims
- **Adversarial**: takes opposing view, attacks assumptions aggressively
- **Verification**: cross-references factual claims against the signal corpus via research crew
- **Synthesis**: reconciles critiques and produces final output
- **Scoring**: scores on clarity (25%), novelty (25%), factual accuracy (25%), strategic value (25%)
- **Research**: retrieves supporting/contradicting evidence from Qdrant + Meilisearch

## No New Docker Services

Phase 4 adds no new Docker containers. LangGraph uses existing Redis for checkpointing. synthesis-worker gains new routes and agent modules.

## Task List

### LangGraph State + Graph

1. **Add `langgraph`, `langchain-core`, `langchain-redis`, `crewai` to `/services/synthesis-worker/requirements.txt`.**

2. **Create `/services/synthesis-worker/agents/state.py`** — `AgentState(TypedDict)` with all fields. This is the typed contract between all agent nodes.

3. **Create `/services/synthesis-worker/agents/debate_graph.py`** — build the `StateGraph`:
   - Add all 6 agent nodes
   - Define conditional edges (skip adversarial if score ≥ threshold)
   - Compile with Redis checkpointer (`AsyncRedisSaver`)
   - Export `debate_graph` and `run_debate(content_id, body, content_type)` helper

### Agent Modules

4. **Create `/services/synthesis-worker/agents/supervisor.py`** — routes the workflow, decides whether to run another round or force synthesis.

5. **Create `/services/synthesis-worker/agents/critic.py`** — given `state.proposal`, produces structured critique objects: `{ dimension, weakness, severity }`.

6. **Create `/services/synthesis-worker/agents/adversarial.py`** — given the proposal and critiques, generates adversarial attacks. Configurable `adversarial_intensity` (0.0–1.0) parameter in system prompt to tune aggression.

7. **Create `/services/synthesis-worker/agents/verification.py`** — calls the CrewAI research crew to retrieve supporting/contradicting evidence for factual claims in the proposal.

8. **Create `/services/synthesis-worker/agents/synthesis.py`** — reconciles proposal + critiques + adversarial attacks + verification results into a final, improved output.

9. **Create `/services/synthesis-worker/agents/scoring.py`** — scores the synthesis on 4 dimensions (0–100 each), computes weighted composite, returns `{ score, subscores, rationale }`.

### Research Crew (CrewAI)

10. **Create `/services/synthesis-worker/agents/research_crew.py`** — CrewAI crew with 3 agents:
    - `ResearchAgent`: queries Qdrant by semantic similarity for supporting evidence
    - `FactAgent`: cross-references specific claims against Meilisearch signal archive
    - `ContextAgent`: retrieves historical context from past clusters

### Debate API Endpoint

11. **Create `/services/synthesis-worker/routes/debate.py`** — `POST /debate` endpoint:
    - Accepts `{ content_id, content_type, body, debate_enabled? }`
    - Runs the LangGraph debate graph
    - Returns `{ final_body, score, debate_transcript }`
    - Writes debate transcript to `agent_runs` table (one row per agent step)
    - Writes final score to `agent_runs` with `workflow=debate, step=scoring`

12. **Create `POST /debate/research` endpoint** — given a claim or assertion, returns supporting/contradicting evidence from the corpus. Called internally by VerificationAgent.

13. **Create `POST /debate/architecture` endpoint** — evaluates an architectural proposal (ADR format input). Returns critique, adversarial review, and synthesized recommendation. Used for Engineering Debate Loop per the master plan.

### Content Pipeline Integration

14. **Update `/services/synthesis-worker/routes/generate.py`** — after initial LLM generation, if `debate_enabled=true` (based on content type rules), call the debate graph before storing the final `body_md`.

### Frontend

15. **Create `src/routes/agents.tsx`** — new monitoring page displaying `agent_runs` table: workflow, step, status, latency_ms, cost_usd, created_at. Shows real-time view of debate loops in progress.

16. **Update `src/components/layout/AppShell.tsx`** — add "Agents" nav item linking to `/agents`.

17. **Add debate score display to content page** — show the ScoringAgent's score and subscores alongside each content item in `src/routes/content.tsx`.

18. **Add debate override toggle** — add a toggle in the content generation UI to force or skip debate for individual items.

### Database Schema

19. **Create Drizzle migration** — new tables and columns:
    - Add `featured boolean default false` to `signals` and `content_items`
    - Create `evaluation_metrics` table: `week_iso`, `avg_score_before_debate`, `avg_score_after_debate`, `pct_skipped_adversarial`, `common_critique_patterns jsonb`
    - Create `prompt_versions` table: `prompt_name`, `body_text`, `version_num`, `created_at`

### Observability

20. **Add prompt version tracking** — each `agent_runs` row should include `prompt_version_id` FK. When a prompt changes, insert a new row in `prompt_versions` first.

21. **Add auto-promotion logic** — after debate scoring, if `score >= 90`, set `featured = true` on the content item / signal.

22. **Add weekly evaluation workflow** — n8n workflow (weekly, Monday 04:00) that aggregates debate scores and writes to `evaluation_metrics`: average quality score before/after debate, % proposals accepted without adversarial round, top critique patterns.

### Architecture Decision Records

23. **Create `/docs/decision-records/` directory** — use the `POST /debate/architecture` endpoint to generate ADRs for all major Phase 4 decisions. Store as markdown files: `adr-001-langgraph-vs-autogen.md`, `adr-002-debate-gate-thresholds.md`, etc.

## Files to Create

```
/services/synthesis-worker/agents/state.py
/services/synthesis-worker/agents/debate_graph.py
/services/synthesis-worker/agents/supervisor.py
/services/synthesis-worker/agents/critic.py
/services/synthesis-worker/agents/adversarial.py
/services/synthesis-worker/agents/verification.py
/services/synthesis-worker/agents/synthesis.py
/services/synthesis-worker/agents/scoring.py
/services/synthesis-worker/agents/research_crew.py
/services/synthesis-worker/routes/debate.py
/packages/prompts/agents/critic.prompt.ts
/packages/prompts/agents/adversarial.prompt.ts
/packages/prompts/agents/synthesis.prompt.ts
/packages/prompts/agents/scoring.prompt.ts
src/routes/agents.tsx
/docs/decision-records/   (directory)
Drizzle migration: featured, evaluation_metrics, prompt_versions
```

## Files to Modify

```
/services/synthesis-worker/requirements.txt   (add langgraph, crewai)
/services/synthesis-worker/routes/generate.py (add debate trigger)
src/routes/content.tsx                        (debate score display, override toggle)
src/components/layout/AppShell.tsx            (add Agents nav item)
src/db/schema.ts                              (new tables/columns)
```

## Environment Variables (Added)

```
DEBATE_ENABLED=true
DEBATE_MODEL=google/gemini-2.5-pro
DEBATE_MAX_ROUNDS=3
DEBATE_SCORE_THRESHOLD=85
CREWAI_MODEL=google/gemini-2.5-flash
LANGGRAPH_REDIS_URL=redis://redis:6379/1
ADVERSARIAL_INTENSITY=0.7
```

## Verification Checklist

- [ ] `POST /debate` returns a full debate transcript with outputs from all 6 agents
- [ ] `agent_runs` table populated after a debate run with one row per agent step
- [ ] High-scoring proposals (score ≥ 85) skip the adversarial round (conditional edge works)
- [ ] Content page shows debate score alongside content items
- [ ] Agents monitoring page (`/agents`) shows live `agent_runs` data
- [ ] `POST /debate/architecture` returns ADR-format critique for a test architectural proposal
- [ ] `prompt_versions` table records version history for a changed prompt

## Known Risks

1. **LLM cost explosion.** Each debate round makes up to 6 LLM calls. With 3 rounds, that is up to 18 calls per content item. Implement hard token budgets per debate run (`max_tokens_per_run` env var) and enforce the `DEBATE_SCORE_THRESHOLD` bypass aggressively (start at 70, tune upward).

2. **LangGraph Redis state serialization.** All `AgentState` fields must be JSON-serializable Python types. Never store embedding vectors or binary data in state — store signal IDs and fetch from Qdrant/DB when needed inside agent functions.

3. **CrewAI + LangGraph compatibility.** CrewAI and LangGraph have overlapping abstractions. Keep them strictly separate: LangGraph handles the debate flow graph; CrewAI handles the research crew invoked by `verification.py`. Do not mix abstractions.

4. **Adversarial agent prompt quality.** If the system prompt is too aggressive, the adversarial agent will block all proposals. If too weak, it adds no value. Start with `ADVERSARIAL_INTENSITY=0.5`, tune over the first 2 weeks of operation. Log intensity alongside each debate run in `agent_runs.input` for analysis.

5. **Redis key expiry for LangGraph checkpoints.** Set Redis key TTL to 24 hours for debate checkpoints to prevent unbounded memory growth. LangGraph's Redis saver accepts a TTL parameter.
