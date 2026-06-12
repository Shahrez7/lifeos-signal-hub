export type Signal = {
  id: string;
  title: string;
  source: "arXiv" | "GitHub" | "RSS" | "HackerNews";
  category: "Infrastructure" | "Agents" | "OSS" | "Enterprise" | "LLMs";
  score: number;
  date: string;
  summary: string;
};

export const signals: Signal[] = [
  { id: "SIG-0481", title: "Sub-quadratic attention via state-space distillation", source: "arXiv", category: "LLMs", score: 94, date: "2026-05-06", summary: "New SSM-transformer hybrid achieves 4x throughput on long context with 0.3% perplexity delta." },
  { id: "SIG-0480", title: "vLLM 0.9 drops with disaggregated prefill", source: "GitHub", category: "Infrastructure", score: 91, date: "2026-05-06", summary: "Major release: prefill/decode separation, 2.1x throughput on H200 clusters." },
  { id: "SIG-0479", title: "Anthropic releases agent skills SDK", source: "RSS", category: "Agents", score: 89, date: "2026-05-05", summary: "Production framework for tool-use agents with built-in eval harness and trace export." },
  { id: "SIG-0478", title: "DSPy 3.0: typed signatures + optimizer composition", source: "GitHub", category: "OSS", score: 84, date: "2026-05-05", summary: "Refactored compiler, type-safe modules, 6 new optimizers including MIPROv3." },
  { id: "SIG-0477", title: "Snowflake Cortex adds embeddings billing tier", source: "RSS", category: "Enterprise", score: 72, date: "2026-05-04", summary: "Pay-per-token embedding API now GA with hybrid search index." },
  { id: "SIG-0476", title: "Speculative decoding with KV cache reuse", source: "arXiv", category: "LLMs", score: 81, date: "2026-05-04", summary: "Cross-request KV reuse in batched serving cuts TTFT by 38% in benchmarks." },
  { id: "SIG-0475", title: "LangGraph Studio 2.0 announced", source: "HackerNews", category: "Agents", score: 67, date: "2026-05-03", summary: "Visual debugger for agent graphs, time-travel state inspection." },
  { id: "SIG-0474", title: "Modal launches edge-region GPU deployments", source: "RSS", category: "Infrastructure", score: 76, date: "2026-05-03", summary: "Sub-50ms cold starts for inference workloads across 14 regions." },
  { id: "SIG-0473", title: "Open-weights MoE 600B from DeepMind Labs", source: "arXiv", category: "LLMs", score: 96, date: "2026-05-02", summary: "Apache-2 licensed, 32 experts × 18B activation, beats GPT-5 on MATH-500." },
  { id: "SIG-0472", title: "Postgres pgvector 0.9 — DiskANN indexing", source: "GitHub", category: "OSS", score: 78, date: "2026-05-02", summary: "Native DiskANN, 10x recall@10 vs HNSW on billion-scale corpora." },
  { id: "SIG-0471", title: "Databricks acquires evaluation startup Comet ML", source: "RSS", category: "Enterprise", score: 58, date: "2026-05-01", summary: "$420M deal consolidates ML observability stack under MosaicAI." },
  { id: "SIG-0470", title: "Browser-use agent reaches 89% on WebArena", source: "arXiv", category: "Agents", score: 88, date: "2026-04-30", summary: "Vision-grounded planner with DOM-aware action space, open weights." },
  { id: "SIG-0469", title: "Ollama adds distributed inference", source: "GitHub", category: "OSS", score: 73, date: "2026-04-30", summary: "Tensor-parallel serving across consumer GPUs with auto-discovery." },
  { id: "SIG-0468", title: "OpenAI introduces 'Verified Tools' marketplace", source: "RSS", category: "Enterprise", score: 64, date: "2026-04-29", summary: "Curated tool registry with revenue share for builders." },
  { id: "SIG-0467", title: "Tinygrad 1.0: 1500-line PyTorch alternative", source: "GitHub", category: "OSS", score: 69, date: "2026-04-28", summary: "Geohot's framework hits 1.0 with AMD ROCm + Apple Metal first-class." },
];

export type Trend = {
  id: string;
  cluster: string;
  momentum: "rising" | "stable" | "fading";
  velocity: number; // pct
  signals: number;
  prevSignals: number;
};

export const trends: Trend[] = [
  { id: "T-01", cluster: "Long-context efficiency", momentum: "rising", velocity: 142, signals: 34, prevSignals: 14 },
  { id: "T-02", cluster: "Open-weight frontier models", momentum: "rising", velocity: 88, signals: 28, prevSignals: 15 },
  { id: "T-03", cluster: "Agent eval harnesses", momentum: "rising", velocity: 61, signals: 22, prevSignals: 14 },
  { id: "T-04", cluster: "GPU disaggregation", momentum: "stable", velocity: 6, signals: 17, prevSignals: 16 },
  { id: "T-05", cluster: "RAG over structured data", momentum: "stable", velocity: -3, signals: 19, prevSignals: 20 },
  { id: "T-06", cluster: "Fine-tuning marketplaces", momentum: "fading", velocity: -34, signals: 8, prevSignals: 12 },
  { id: "T-07", cluster: "Prompt-engineering DSLs", momentum: "fading", velocity: -41, signals: 6, prevSignals: 10 },
];

export type ContentItem = {
  id: string;
  type: "Newsletter" | "LinkedIn" | "Article";
  title: string;
  status: "Pending" | "Generating" | "Ready" | "Published";
  preview: string;
  updated: string;
};

export const contentItems: ContentItem[] = [
  {
    id: "CT-091",
    type: "Newsletter",
    title: "Weekly Signal — Issue 091",
    status: "Ready",
    updated: "2026-05-07 09:14",
    preview: "Three threads dominated this week's intake: long-context efficiency hit a tipping point with state-space hybrids matching transformer quality at 4x throughput; open-weight 600B MoE from DeepMind Labs reset the frontier benchmark conversation; and agent eval finally got its 'pytest moment' as Anthropic shipped a production SDK with built-in trace export...",
  },
  {
    id: "CT-090",
    type: "LinkedIn",
    title: "5-post thread on open-weight MoE",
    status: "Generating",
    updated: "2026-05-07 09:21",
    preview: "[1/5] Open-weights just ate another moat.\n\nDeepMind Labs dropped a 600B MoE under Apache-2 this morning. 32 experts × 18B activation. Beats GPT-5 on MATH-500.\n\nThe 'closed labs have insurmountable lead' thesis is officially on life support.\n\n[2/5] Why this one matters more than the last...",
  },
  {
    id: "CT-089",
    type: "Article",
    title: "The Disaggregated Inference Era",
    status: "Pending",
    updated: "2026-05-07 08:02",
    preview: "Outline ready. 6 sections drafted. Awaiting source synthesis from SIG-0480, SIG-0476, SIG-0474. Estimated 2,400 words. Target publication: Mon 2026-05-11.",
  },
];

export const archive = Array.from({ length: 42 }).map((_, i) => {
  const base = signals[i % signals.length];
  return { ...base, id: `SIG-${(420 - i).toString().padStart(4, "0")}`, date: new Date(2026, 3, 28 - Math.floor(i / 2)).toISOString().slice(0, 10) };
});

export const systemStats = {
  status: "OPERATIONAL",
  lastIngest: "2026-05-07 09:42:18 UTC",
  signalsProcessed: 12847,
  papersIngested: 3219,
  postsGenerated: 184,
  topCategory: "LLMs",
  uptime: "47d 14h 22m",
};
