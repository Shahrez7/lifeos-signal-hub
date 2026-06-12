# LifeOS Signal Hub

An AI-powered signal ingestion and synthesis platform that autonomously collects, processes, and generates insights from multiple data sources.

## Architecture

```
Ingestion → Synthesis → Generation → Publication
```

- **Ingestion**: n8n workflows collect signals (daily clusters, weekly analysis, content scheduling)
- **Synthesis**: FastAPI workers embed and store signals into Qdrant vector store + PostgreSQL (pgvector)
- **Generation**: Temporal durable workflows orchestrate CrewAI multi-agent debate loops and LangGraph adversarial pipelines
- **Publication**: Ghost CMS + Listmonk newsletter delivery

## Stack

| Layer | Technology |
|---|---|
| Backend | Python FastAPI |
| Orchestration | Temporal (durable workflows) |
| Multi-agent AI | CrewAI, LangGraph |
| Vector DB | Qdrant + PostgreSQL pgvector |
| Cache | Redis |
| Workflow Automation | n8n |
| Search | Meilisearch |
| LLM Gateway | LiteLLM (OpenAI, etc.) |
| Infrastructure | Docker Compose |

## Services

- `services/synthesis-worker/` — embeds and stores incoming signals
- `services/temporal-worker/` — runs durable AI workflows
- `infrastructure/` — Docker Compose stack (PostgreSQL, Redis, Qdrant, Temporal, n8n, Ghost, Listmonk)
- `infrastructure/n8n/workflows/` — automation workflows (daily ingestion, weekly analysis, content pipeline)

## Key Patterns

- **Append-only signal storage** — signals are never mutated, only added
- **Durable workflows** — Temporal ensures pipeline steps survive crashes and retries
- **Multi-agent adversarial debate** — LangGraph runs two agents that challenge each other's synthesis before finalizing output
- **Hive-style partitioning** — signals partitioned by source and date for efficient querying

## Setup

```bash
cp infrastructure/.env.example infrastructure/.env
# Fill in your API keys

cd infrastructure
docker compose up -d
```
