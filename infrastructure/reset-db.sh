#!/usr/bin/env bash
# Wipe all signal/content data and re-seed sources for a fresh test run.
# Auth users are preserved. Run from the infrastructure/ directory.
set -e

COMPOSE="docker compose"
PG="$COMPOSE exec -T postgres psql -U lifeos -d lifeos"

echo "==> Wiping data tables..."
$PG <<'SQL'
TRUNCATE TABLE
  content_versions,
  content_sources,
  content_items,
  analyses,
  cluster_signals,
  clusters,
  signal_scores,
  signals,
  ingest_runs,
  agent_runs,
  sources
  RESTART IDENTITY CASCADE;
SQL

echo "==> Re-seeding sources..."
$PG <<'SQL'
INSERT INTO sources (kind, name, url, config) VALUES
  ('arxiv',      'arXiv cs.AI',        'http://export.arxiv.org/api/query',          '{"query":"cat:cs.AI OR cat:cs.LG OR cat:cs.CL","max_results":50}'),
  ('github',     'GitHub Trending AI', 'https://api.github.com/search/repositories', '{"q":"topic:llm OR topic:agents OR topic:ai-infrastructure","sort":"stars"}'),
  ('hackernews', 'HN Top Stories',     'https://hacker-news.firebaseio.com/v0',       '{"limit":30}'),
  ('openalex',   'OpenAlex AI Papers', 'https://api.openalex.org/works',             '{"concept":"C154945302"}'),
  ('rss', 'Google Research',  'https://blog.research.google/feeds/posts/default?alt=rss', '{}'),
  ('rss', 'OpenAI Blog',      'https://openai.com/news/rss.xml',          '{}'),
  ('rss', 'HuggingFace Blog', 'https://huggingface.co/blog/feed.xml',     '{}'),
  ('rss', 'DeepMind Blog',    'https://deepmind.google/blog/rss.xml',     '{}'),
  ('rss', 'BAIR Blog',        'https://bair.berkeley.edu/blog/feed.xml',  '{}');
SQL

echo "==> Resetting Qdrant collection..."
curl -s -X DELETE http://localhost:6333/collections/signals | python3 -c "import sys,json; d=json.load(sys.stdin); print('Qdrant:', d)"
curl -s -X PUT http://localhost:6333/collections/signals \
  -H "Content-Type: application/json" \
  -d '{"vectors":{"size":1536,"distance":"Cosine"}}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('Qdrant recreated:', d)"

echo "==> Resetting Meilisearch index..."
curl -s -X DELETE "http://localhost:7700/indexes/signals" \
  -H "Authorization: Bearer 057f6da9a4341124f67442d7736851cf" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('Meilisearch:', d)"

echo ""
echo "Done. Sources seeded:"
$PG -c "SELECT kind, name, enabled FROM sources ORDER BY kind, name;"
echo ""
echo "Next: run ingestion with:"
echo "  curl -X POST http://127.0.0.1:3002/api/internal/ingest \\"
echo "    -H 'x-internal-key: \$(grep INTERNAL_API_KEY .env | cut -d= -f2)'"
