/**
 * Trigger live signal ingestion via the internal engine API.
 *
 * Prerequisites on the server:
 *   - Internal engine running (PM2 lifeos-engine, default port 3002)
 *   - INTERNAL_API_KEY in root .env
 *   - Synthesis worker on :8001 for embed/entities (optional but recommended)
 *   - Real sources enabled in `sources` table (from init.sql)
 *
 * Usage:
 *   node scripts/run-ingest.mjs
 *   ENGINE_URL=http://127.0.0.1:3002 node scripts/run-ingest.mjs
 */
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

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

loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, "apps/web/.env.local"));

const ENGINE_URL = (process.env.ENGINE_URL ?? "http://127.0.0.1:3002").replace(/\/$/, "");
const KEY = process.env.INTERNAL_API_KEY;

if (!KEY) {
  console.error("INTERNAL_API_KEY not set in .env");
  process.exit(1);
}

async function post(path, body = {}, timeoutMs = 120_000) {
  const res = await fetch(`${ENGINE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-key": KEY,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${path} → ${res.status}: ${text.slice(0, 500)}`);
  }
  return json;
}

console.log("\n=== Run live ingestion ===\n");
console.log(`  Engine: ${ENGINE_URL}`);

try {
  const ingest = await post("/api/internal/ingest", {});
  console.log("\nIngest results:");
  for (const r of ingest.results ?? []) {
    console.log(`  ${r.source}: seen=${r.seen} fresh=${r.fresh} failed=${r.failed}${r.error ? ` err=${r.error}` : ""}`);
  }
  console.log(`  Totals: fresh=${ingest.totals?.fresh ?? 0} seen=${ingest.totals?.seen ?? 0}`);

  const fresh = Number(ingest.totals?.fresh ?? 0);
  const scoreLimit = Math.min(50, Math.max(1, Number(process.env.SCORE_LIMIT) || 15));
  const scoreRounds = Math.min(10, Math.max(1, Number(process.env.SCORE_ROUNDS) || 5));

  console.log("\nScoring unscored signals (this can take several minutes)…");
  console.log(`  ${scoreLimit} signals per round, up to ${scoreRounds} rounds — set SCORE_LIMIT / SCORE_ROUNDS to tune`);
  try {
    let totalScored = 0;
    for (let round = 0; round < scoreRounds; round++) {
      process.stdout.write(`  Round ${round + 1}/${scoreRounds}… `);
      const score = await post("/api/internal/score", { limit: scoreLimit }, 600_000);
      const n = Number(score.scored ?? 0);
      const total = Number(score.total ?? 0);
      totalScored += n;
      console.log(`scored ${n}/${total}`);
      if (n === 0) break;
    }
    console.log(`  Done: ${totalScored} signals scored this run`);
    if (totalScored === 0) {
      console.log("  (All caught up, or LiteLLM/OpenAI error — check: pm2 logs lifeos-engine --lines 30)");
    }
  } catch (scoreErr) {
    console.warn("\n  Scoring failed (ingest still OK). Feed works without Confidence % until fixed.");
    console.warn(`  ${scoreErr instanceof Error ? scoreErr.message : scoreErr}`);
    console.warn("  Fix: LiteLLM on :4000, OPENAI_API_KEY + AI_GATEWAY_URL in .env, pm2 restart lifeos-engine --update-env");
  }

  if (fresh === 0) {
    console.log("\nNo new signals ingested this run (already in DB).");
  }
  console.log("\nNext: refresh https://lifeoscore.ai/app/feed");
  console.log("Re-run this script to score more backlog, or set SCORE_ROUNDS=10 SCORE_LIMIT=20");
} catch (err) {
  console.error("\nFailed:", err instanceof Error ? err.message : err);
  console.error("\nTips:");
  console.error("  pm2 list   # lifeos-engine should be online");
  console.error("  ENGINE_URL=http://127.0.0.1:3002 node scripts/run-ingest.mjs");
  process.exit(1);
}
