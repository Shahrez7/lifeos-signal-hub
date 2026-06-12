/**
 * STAGING / LOCAL ONLY — do not run on production (lifeoscore.ai).
 * Use scripts/purge-demo-data.mjs + scripts/run-ingest.mjs for live data.
 *
 * Enrich DB with fake signals for client demos: feed, trends, reports, watchlist, saved.
 *
 * Usage (local or staging DB only):
 *   node scripts/seed-client-demo.mjs
 *
 * Optional:
 *   DEMO_EMAIL=testuser@gmail.com
 */
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import postgres from "postgres";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv(resolve(root, "apps/web/.env.local"));
loadEnv(resolve(root, ".env"));

const DEMO_EMAIL = process.env.DEMO_EMAIL ?? "testuser@gmail.com";
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

const forceLocal = process.argv.includes("--force-local");
const isProdLike =
  /lifeoscore\.ai/i.test(url) ||
  process.env.NODE_ENV === "production" ||
  process.env.LIFEOS_DISABLE_DEMO_SEED === "1";

if (isProdLike && !forceLocal) {
  console.error(
    "\nRefusing to seed demo data on a production database.\n" +
      "  Purge + live ingest:  node scripts/purge-demo-data.mjs --confirm && node scripts/run-ingest.mjs\n" +
      "  Or GitHub Actions → Go live (purge demo + ingest)\n"
  );
  process.exit(1);
}

const sql = postgres(url, { max: 1 });

const EXTRA_SIGNALS = [
  {
    hash: "demo-agent-swarm-001",
    title: "OpenAI ships multi-agent task runner for enterprise workflows",
    category: "Agents",
    summary:
      "New API primitives let teams chain specialized agents with shared memory and audit trails — early adopters report 40% faster ops automation.",
    analysis: {
      strategic: "Multi-agent orchestration moves from research demos to enterprise SKUs — workflow automation incumbents face a platform shift.",
      opportunity: "Founders: prototype one multi-agent workflow on the new API this month. Agencies: sell a 2-week 'agent workflow audit' to ops-heavy clients.",
      enterprise: "Buyers will require audit trails and shared memory isolation — position compliance-ready architecture in RFPs.",
      economic: "Watch ServiceNow, UiPath, and horizontal SaaS — seat expansion narratives may re-rate on agent-native automation.",
    },
  },
  {
    hash: "demo-infra-kv-002",
    title: "vLLM 0.6 cuts KV-cache memory 50% on long-context workloads",
    category: "Infrastructure",
    summary:
      "PagedAttention improvements land in production builds; inference cost curves shift for 128k+ token pipelines.",
    analysis: {
      strategic: "Long-context products become economically viable 6–12 months earlier than projected — first movers on doc-heavy UX win.",
      opportunity: "Founders: re-benchmark inference COGS on your top 3 features with vLLM 0.6 before next pricing decision.",
      enterprise: "CTOs will ask for token-cost projections in vendor reviews — bring updated unit economics to renewal conversations.",
      economic: "GPU rental margins compress for providers; application-layer gross margins expand for efficient inference stacks.",
    },
  },
  {
    hash: "demo-ent-copilot-003",
    title: "Fortune 500 rollout: Microsoft Copilot Studio hits 2M seats",
    category: "Enterprise",
    summary:
      "Internal memo leak suggests attach rate doubled QoQ; services firms racing to productize migration playbooks.",
    analysis: {
      strategic: "Enterprise copilot attach rates validate budget lines — implementation quality, not model choice, becomes the differentiator.",
      opportunity: "Agencies: package a fixed-price Copilot rollout playbook (assessment → pilot → governance). Founders: avoid head-on Microsoft collisions in generic copilots.",
      enterprise: "Procurement will standardize on Microsoft stack — integrate or interoperate; rip-and-replace pitches fail.",
      economic: "SI and advisory firms capturing migration spend — $500M+ services wave over next 4 quarters.",
    },
  },
  {
    hash: "demo-oss-mistral-004",
    title: "Mistral open-weights model tops coding leaderboard at 7B params",
    category: "OSS",
    summary:
      "Community fine-tunes show strong agentic tool-use; edge deployment story strengthens vs. closed APIs.",
    analysis: {
      strategic: "Small open models viable for agent tool-use — edge and on-prem deployments disrupt API-only strategies.",
      opportunity: "Founders: test 7B-class models for your highest-volume agent loop; cut inference cost 60–80% if quality holds.",
      enterprise: "Regulated industries accelerate on-prem pilots — OSS weights remove data residency blockers.",
      economic: "Closed API pricing power erodes in coding/agent verticals; margin shifts to deployment and orchestration layers.",
    },
  },
  {
    hash: "demo-llm-gemini-005",
    title: "Google expands Gemini context to 2M tokens in public preview",
    category: "LLMs",
    summary:
      "Document-heavy enterprise use cases (legal, R&D archives) get a step-change; pricing still opaque.",
    analysis: {
      strategic: "2M context reopens entire product categories (contract review, codebase QA) previously blocked by chunking friction.",
      opportunity: "Founders: ship one 'whole-corpus' feature demo targeting legal or R&D buyers within 6 weeks.",
      enterprise: "Legal and compliance teams become early adopters — lead with auditability and citation accuracy, not raw window size.",
      economic: "Context-length arms race intensifies; winners pair window size with retrieval quality and cost controls.",
    },
  },
  {
    hash: "demo-agent-framework-006",
    title: "LangGraph 2.0 adds human-in-the-loop checkpoints for production agents",
    category: "Agents",
    summary:
      "Framework maturity signal: observability, rollback, and compliance hooks now first-class in OSS stack.",
    analysis: {
      strategic: "Production agent requirements (HITL, rollback) now framework-native — DIY orchestration loses to standardized stacks.",
      opportunity: "Founders: migrate agent prototypes to LangGraph checkpoints before scaling; reduces compliance rework. Agencies: offer 'agent production readiness' sprints — HITL design, rollback paths, observability dashboards.",
      enterprise: "Risk teams will mandate human checkpoints for customer-facing agents — bake into architecture docs now.",
      economic: "LangChain ecosystem consolidates agent infra spend; point-solution orchestrators face acqui-hire or fade.",
    },
  },
  {
    hash: "demo-infra-nvidia-007",
    title: "NVIDIA Blackwell inference SKUs listed — 4× throughput vs H100 class",
    category: "Infrastructure",
    summary:
      "Cloud providers publishing early benchmarks; capacity planning windows compress for AI-native startups.",
    analysis: {
      strategic: "Inference throughput leap compresses hardware upgrade cycles — products priced on old COGS models gain margin overnight.",
      opportunity: "Founders: model Blackwell vs H100 break-even for your workload; negotiate reserved capacity before Q3 demand spike.",
      enterprise: "Cloud procurement teams will re-bid inference contracts — vendors with flexible migration paths win renewals.",
      economic: "NVIDIA maintains pricing power; cloud providers pass through gains selectively — watch spot price drops as leading indicator.",
    },
  },
  {
    hash: "demo-ent-governance-008",
    title: "EU AI Act enforcement timeline clarified for foundation model deployers",
    category: "Enterprise",
    summary:
      "Compliance teams prioritizing model cards, logging, and human oversight — advisory demand spike expected.",
    analysis: {
      strategic: "Regulatory clarity accelerates EU enterprise adoption — compliance-ready vendors capture deals stalled since 2024.",
      opportunity: "Agencies: launch EU AI Act readiness assessment (2-week deliverable). Founders: publish model cards and logging specs proactively.",
      enterprise: "Legal will block deployments without documentation — budget for compliance tooling in FY27 plans.",
      economic: "GRC and audit software vendors see inbound spike; foundation model deployers face 15–20% compliance overhead.",
    },
  },
  {
    hash: "demo-oss-rag-009",
    title: "LlamaIndex launches managed RAG pipeline with hybrid search default",
    category: "OSS",
    summary:
      "OSS RAG stack consolidating; agencies can ship client knowledge bases faster with less custom glue code.",
    analysis: {
      strategic: "RAG commoditizes further — differentiation shifts to data quality, evaluation, and domain-specific retrieval tuning.",
      opportunity: "Agencies: productize 'knowledge base in 10 days' using managed RAG; Founders: don't rebuild pipelines — customize evals.",
      enterprise: "IT prefers managed RAG with SLAs over bespoke stacks — shorten security review cycles with vendor-backed options.",
      economic: "Custom RAG project margins compress; recurring managed-service margins expand for implementers.",
    },
  },
  {
    hash: "demo-llm-reasoning-010",
    title: "Anthropic publishes chain-of-thought distillation method for smaller models",
    category: "LLMs",
    summary:
      "Reasoning quality gap narrows between frontier and mid-tier models — implications for cost-sensitive products.",
    analysis: {
      strategic: "Reasoning distillation closes quality gap — products can downgrade model tier without UX regression.",
      opportunity: "Founders: A/B test distilled 8B vs frontier on your hardest eval set; cut inference spend if parity within 5%.",
      enterprise: "CFOs push model downgrades in cost reviews — prepare eval evidence before Q3 budget cycles.",
      economic: "Frontier API revenue growth slows in reasoning-heavy verticals; fine-tune and distillation tooling captures spend.",
    },
  },
  {
    hash: "demo-agent-browser-011",
    title: "Computer-use agents pass 72% on real-world web automation benchmark",
    category: "Agents",
    summary:
      "Browser agents moving from demo to pilot; vertical SaaS incumbents face disintermediation risk in ops tools.",
    analysis: {
      strategic: "Browser agents cross pilot threshold — ops automation and vertical SaaS with repetitive UI workflows face disruption.",
      opportunity: "Founders: identify one internal workflow with >10 manual browser steps; pilot computer-use agent this quarter.",
      enterprise: "Ops teams will pilot browser agents for back-office tasks — start with low-risk internal processes, not customer-facing.",
      economic: "RPA and legacy automation vendors most exposed; agent-native startups can undercut services-heavy implementations.",
    },
  },
  {
    hash: "demo-infra-serverless-012",
    title: "Modal + Baseten partner on burst GPU for agent inference",
    category: "Infrastructure",
    summary:
      "Serverless GPU pricing war heats up; founders can defer capex for bursty agent workloads.",
    analysis: {
      strategic: "Burst GPU partnerships remove capex barrier for agent startups — experimentation velocity beats reserved capacity planning.",
      opportunity: "Founders: move spiky agent workloads to serverless GPU; keep reserved capacity only for steady-state baselines.",
      enterprise: "FinOps teams favor burst pricing for non-production agents — align cloud strategy with workload elasticity.",
      economic: "Serverless GPU margins compress as Modal, Baseten, and Replicate compete; net winner is application layer.",
    },
  },
];

/** Unique analyses for original test-* seed signals */
const TEST_SIGNAL_ANALYSIS = {
  "test-agent-001": {
    strategic: "Developer mindshare consolidating around composable agent stacks — early ecosystem bets compound.",
    opportunity: "Founders: track top 5 agent repos weekly; fork or integrate before APIs stabilize.",
    enterprise: "Platform teams evaluating agent frameworks for internal tools — pilot one OSS stack Q2.",
    economic: "GitHub star velocity correlates with seed round timing in agent infra — watch for Series A clusters.",
  },
  "test-infra-001": {
    strategic: "GPU spot market volatility creates arbitrage windows for inference-heavy products.",
    opportunity: "Founders: re-run unit economics on inference-heavy features; target 30% COGS reduction via spot/reserved mix.",
    enterprise: "Cloud cost reviews intensify — bring GPU utilization dashboards to CFO conversations.",
    economic: "Inference margin expansion for apps; compression for underutilized reserved GPU contracts.",
  },
  "test-ent-001": {
    strategic: "Enterprise LLM deployment playbooks signal buyer education phase — services gap before product maturity.",
    opportunity: "Agencies: productize 'enterprise LLM readiness' workshop. Founders: sell into implementation pain, not model hype.",
    enterprise: "CIOs want phased rollouts with measurable ROI gates — align sales motion to pilot → expand playbook.",
    economic: "Professional services revenue precedes platform consolidation — 12–18 month services window.",
  },
  "test-oss-001": {
    strategic: "Open models matching closed APIs on coding benchmarks — default 'frontier-only' strategy weakens.",
    opportunity: "Founders: benchmark OSS vs API on your coding agent; switch if within 10% quality at 20% cost.",
    enterprise: "Security teams more open to on-prem OSS for code tasks — accelerate air-gapped pilots.",
    economic: "API revenue at risk in coding vertical; fine-tuning and hosting services gain share.",
  },
  "test-llm-001": {
    strategic: "Context window expansion unlocks document-native products without chunking hacks.",
    opportunity: "Founders: prototype one feature that ingests full documents (contracts, repos) without RAG chunking.",
    enterprise: "Legal and research teams first adopters — prioritize citation accuracy in demos.",
    economic: "Long-context pricing remains opaque — negotiate enterprise caps before scaling usage.",
  },
  "test-agent-002": {
    strategic: "Capital flowing to agent orchestration — horizontal platforms vs vertical wedges diverge.",
    opportunity: "Founders: pick vertical wedge with defensible workflow data; avoid generic orchestration plays.",
    enterprise: "Corp dev teams acqui-hiring agent startups — position for strategic interest if vertical fit clear.",
    economic: "Series A valuations in agent orchestration remain elevated — due diligence focuses on retention, not hype.",
  },
};

const CLUSTERS = [
  { label: "Agent orchestration", momentum: "rising", velocity: 48, count: 9, desc: "Multi-agent frameworks, tool-use APIs, and production checkpoints." },
  { label: "Inference cost curve", momentum: "rising", velocity: 41, count: 7, desc: "KV-cache, quantization, and new GPU SKUs driving $/token down." },
  { label: "Enterprise copilots", momentum: "stable", velocity: 12, count: 5, desc: "Seat expansion, governance, and rollout playbooks at F500." },
  { label: "Open model ecosystem", momentum: "rising", velocity: 35, count: 8, desc: "OSS weights, fine-tunes, and edge deployment momentum." },
  { label: "Long-context race", momentum: "rising", velocity: 29, count: 6, desc: "1M–2M token windows opening document-heavy use cases." },
  { label: "Legacy RPA displacement", momentum: "fading", velocity: -8, count: 3, desc: "Classic RPA narratives losing share to LLM-native automation." },
];

const REPORTS = [
  {
    title: "Weekly Intelligence Brief — May 2026",
    type: "newsletter",
    week: "2026-W20",
    body: `# Weekly Intelligence Brief

## Executive summary
Agent orchestration and inference economics dominated the week. Three signals warrant immediate operator attention.

## Top signals
1. **Multi-agent APIs** — enterprise workflow automation entering production
2. **KV-cache breakthroughs** — long-context costs falling faster than forecasts
3. **Open model coding gains** — 7B class models viable for agent tool-use

## Operator actions (Founders)
- Run a 2-week spike on agent orchestration for your core workflow
- Re-quote inference COGS with latest vLLM builds

## Operator actions (Agencies)
- Productize a "2-week agent pilot" with fixed deliverables
- Lead with governance checklist for EU AI Act readiness

## Trend watch
Agent orchestration cluster velocity +48% over 12 weeks.`,
  },
  {
    title: "Deep Dive: Inference Infrastructure 2026",
    type: "research_article",
    week: "2026-W19",
    body: `# Inference Infrastructure 2026

## Thesis
The next 12 months reward teams that treat inference as a product surface, not a cost center.

## Key dynamics
- GPU generation leaps (Blackwell class) compress upgrade cycles
- Serverless GPU partnerships reduce burst-capacity risk for startups
- Long-context workloads re-price entire RAG architectures

## Implications
Founders should model **$/1M tokens** scenarios across 3 providers before committing to architecture.`,
  },
  {
    title: "Enterprise AI Deployment Playbook",
    type: "newsletter",
    week: "2026-W18",
    body: `# Enterprise AI Deployment Playbook

## Phase 1 — Discover (week 1–2)
Map high-friction workflows; prioritize those with structured inputs and measurable SLAs.

## Phase 2 — Pilot (week 3–6)
Single team, single workflow, human-in-the-loop default. Log every failure mode.

## Phase 3 — Scale (week 7+)
Governance pack: model cards, access controls, rollback procedures.

## This week's signal
Fortune 500 copilot seat expansion confirms enterprise budget line exists — competition shifts to implementation quality.`,
  },
];

async function ensureSource() {
  let [source] = await sql`SELECT id FROM sources LIMIT 1`;
  if (source) return source.id;

  [source] = await sql`
    INSERT INTO sources (kind, name, url, enabled, config)
    VALUES ('rss', 'LifeOS Demo Source', 'https://example.com/feed', true, '{}'::jsonb)
    RETURNING id
  `;
  return source.id;
}

async function upsertAnalyses(signalId, analysis) {
  for (const [dimension, body] of Object.entries(analysis)) {
    if (!body) continue;
    await sql`
      INSERT INTO analyses (signal_id, dimension, body)
      VALUES (${signalId}, ${dimension}::analysis_dimension, ${body})
      ON CONFLICT (signal_id, dimension) DO UPDATE SET body = EXCLUDED.body
    `;
  }
}

async function upsertSignal(sourceId, { hash, title, category, summary, analysis, publicSample = false }) {
  const [sig] = await sql`
    INSERT INTO signals (source_id, title, url, summary_raw, category, content_hash, published_at, is_public_sample)
    VALUES (
      ${sourceId},
      ${title},
      ${"https://lifeoscore.ai/signals/" + hash},
      ${summary},
      ${category}::signal_category,
      ${hash},
      NOW() - (random() * interval '7 days'),
      ${publicSample}
    )
    ON CONFLICT (content_hash) DO UPDATE SET
      title = EXCLUDED.title,
      summary_raw = EXCLUDED.summary_raw,
      is_public_sample = EXCLUDED.is_public_sample
    RETURNING id
  `;

  const score = 72 + Math.floor(Math.random() * 23);
  await sql`
    DELETE FROM signal_scores WHERE signal_id = ${sig.id} AND scorer = 'lifeos-v1'
  `;
  await sql`
    INSERT INTO signal_scores (signal_id, scorer, score, rationale)
    VALUES (${sig.id}, 'lifeos-v1', ${score}, 'demo seed')
  `;

  if (analysis) {
    await upsertAnalyses(sig.id, analysis);
  }

  return sig.id;
}

async function main() {
  console.log("\n=== Seed client demo data ===\n");

  const sourceId = await ensureSource();

  // Upgrade bland summaries on earlier test seeds
  await sql`
    UPDATE signals SET summary_raw = CASE content_hash
      WHEN 'test-agent-001' THEN 'GitHub momentum confirms developer mindshare shift toward composable agent stacks.'
      WHEN 'test-infra-001' THEN 'Cloud GPU spot pricing moved sharply — re-run unit economics on inference-heavy features.'
      WHEN 'test-ent-001' THEN 'Playbook-style enterprise content signals buyer education phase for LLM rollouts.'
      WHEN 'test-oss-001' THEN 'Benchmark leap at small parameter counts challenges default "frontier-only" product strategy.'
      WHEN 'test-llm-001' THEN 'Context window arms race accelerates; document QA and code-repo agents benefit first.'
      WHEN 'test-agent-002' THEN 'Capital flowing to orchestration layer — validate positioning vs. horizontal platforms.'
      ELSE summary_raw
    END
    WHERE content_hash LIKE 'test-%'
  `;

  for (const [hash, analysis] of Object.entries(TEST_SIGNAL_ANALYSIS)) {
    const [sig] = await sql`SELECT id FROM signals WHERE content_hash = ${hash} LIMIT 1`;
    if (sig) await upsertAnalyses(sig.id, analysis);
  }

  for (let i = 0; i < EXTRA_SIGNALS.length; i++) {
    const s = EXTRA_SIGNALS[i];
    await upsertSignal(sourceId, { ...s, publicSample: i < 5 });
  }

  const signalIds = (
    await sql`SELECT id FROM signals WHERE duplicate_of IS NULL ORDER BY ingested_at DESC LIMIT 30`
  ).map((r) => r.id);

  console.log(`  Signals ready: ${signalIds.length}`);

  // Trends clusters
  let clusterCount = 0;
  for (const c of CLUSTERS) {
    const existing = await sql`
      SELECT id FROM clusters WHERE label = ${c.label} LIMIT 1
    `;
    let clusterId = existing[0]?.id;
    if (!clusterId) {
      const [row] = await sql`
        INSERT INTO clusters (label, week_iso, momentum, velocity_pct, signal_count, description)
        VALUES (${c.label}, '2026-W20', ${c.momentum}::cluster_momentum, ${c.velocity}, ${c.count}, ${c.desc})
        RETURNING id
      `;
      clusterId = row.id;
    } else {
      await sql`
        UPDATE clusters SET momentum = ${c.momentum}::cluster_momentum, velocity_pct = ${c.velocity},
          signal_count = ${c.count}, description = ${c.desc}
        WHERE id = ${clusterId}
      `;
    }
    clusterCount++;

    const linked = signalIds.slice(0, Math.min(c.count, signalIds.length));
    for (const signalId of linked) {
      await sql`
        INSERT INTO cluster_signals (cluster_id, signal_id, distance)
        VALUES (${clusterId}, ${signalId}, ${Math.random() * 0.3})
        ON CONFLICT DO NOTHING
      `.catch(() =>
        sql`INSERT INTO cluster_signals (cluster_id, signal_id) VALUES (${clusterId}, ${signalId})`,
      );
    }
  }
  console.log(`  Trend clusters: ${clusterCount}`);

  // Reports
  let reportCount = 0;
  for (const r of REPORTS) {
    const exists = await sql`SELECT id FROM content_items WHERE title = ${r.title} LIMIT 1`;
    if (exists.length === 0) {
      await sql`
        INSERT INTO content_items (type, title, status, body_md, week_iso, published_at)
        VALUES (
          ${r.type}::content_type,
          ${r.title},
          'published'::content_status,
          ${r.body},
          ${r.week},
          NOW() - (random() * interval '14 days')
        )
      `;
      reportCount++;
    }
  }
  const [{ count: totalReports }] = await sql`
    SELECT COUNT(*)::int AS count FROM content_items WHERE status = 'published'
  `;
  console.log(`  Reports published: ${totalReports} (+${reportCount} new)`);

  // Demo user watchlist + saved
  const [user] = await sql`SELECT id FROM "user" WHERE email = ${DEMO_EMAIL} LIMIT 1`;
  if (!user) {
    console.log(`  ⚠ Demo user ${DEMO_EMAIL} not found — skip watchlist/saved`);
  } else {
    let [watchlist] = await sql`
      SELECT id FROM watchlists WHERE user_id = ${user.id} ORDER BY created_at LIMIT 1
    `;
    if (!watchlist) {
      [watchlist] = await sql`
        INSERT INTO watchlists (user_id, name)
        VALUES (${user.id}, 'Client Demo Watchlist')
        RETURNING id
      `;
    }

    for (const signalId of signalIds.slice(0, 8)) {
      await sql`
        INSERT INTO watchlist_items (watchlist_id, signal_id)
        VALUES (${watchlist.id}, ${signalId})
        ON CONFLICT DO NOTHING
      `;
    }

    for (const signalId of signalIds.slice(0, 4)) {
      await sql`
        INSERT INTO saved_signals (user_id, signal_id)
        VALUES (${user.id}, ${signalId})
        ON CONFLICT DO NOTHING
      `;
    }

    const [{ wl }] = await sql`
      SELECT COUNT(*)::int AS wl FROM watchlist_items WHERE watchlist_id = ${watchlist.id}
    `;
    const [{ saved }] = await sql`
      SELECT COUNT(*)::int AS saved FROM saved_signals WHERE user_id = ${user.id}
    `;
    console.log(`  Demo watchlist items: ${wl}`);
    console.log(`  Demo saved signals: ${saved}`);
  }

  console.log("\n✓ Client demo data ready. Refresh https://lifeoscore.ai/app/feed\n");
}

try {
  await main();
} catch (err) {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  await sql.end();
}
