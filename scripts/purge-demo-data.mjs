/**
 * Remove all client-demo and sprint test signals from the database.
 * Use on production before switching to live ingestion.
 *
 * Usage (VPS or local with DATABASE_URL):
 *   node scripts/purge-demo-data.mjs
 *   node scripts/purge-demo-data.mjs --confirm   # required on production hostnames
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

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

const confirm = process.argv.includes("--confirm");
const isProdLike =
  /lifeoscore\.ai/i.test(url) ||
  process.env.LIFEOS_ALLOW_PURGE === "1" ||
  process.env.NODE_ENV === "production";

if (isProdLike && !confirm && !process.argv.includes("--force-local")) {
  console.error("\nProduction database detected. Re-run with:\n  node scripts/purge-demo-data.mjs --confirm\n");
  process.exit(1);
}

const DEMO_REPORT_TITLES = [
  "Weekly Intelligence Brief — May 2026",
  "Deep Dive: Inference Infrastructure 2026",
  "Enterprise AI Deployment Playbook",
];

const DEMO_CLUSTER_LABELS = [
  "Agent orchestration",
  "Inference cost curve",
  "Enterprise copilots",
  "Open model ecosystem",
  "Long-context race",
  "Legacy RPA displacement",
];

const sql = postgres(url, { max: 1 });

try {
  console.log("\n=== Purge demo & test data ===\n");

  const demoSignals = await sql`
    SELECT id FROM signals
    WHERE content_hash LIKE 'demo-%'
       OR content_hash LIKE 'test-%'
       OR content_hash LIKE 's%-test-%'
       OR url LIKE 'https://lifeoscore.ai/signals/demo-%'
       OR url LIKE 'https://lifeoscore.ai/signals/test-%'
  `;
  const demoIds = demoSignals.map((r) => r.id);
  console.log(`  Demo/test signals to remove: ${demoIds.length}`);

  if (demoIds.length > 0) {
    await sql`DELETE FROM saved_signals WHERE signal_id = ANY(${demoIds}::uuid[])`;
    await sql`DELETE FROM watchlist_items WHERE signal_id = ANY(${demoIds}::uuid[])`;
    await sql`DELETE FROM signal_views WHERE signal_id = ANY(${demoIds}::uuid[])`;
    const deleted = await sql`
      DELETE FROM signals WHERE id = ANY(${demoIds}::uuid[]) RETURNING id
    `;
    console.log(`  Deleted signals: ${deleted.length}`);
  }

  const demoClusters = await sql`
    SELECT id FROM clusters WHERE label = ANY(${DEMO_CLUSTER_LABELS}::text[])
  `;
  const clusterIds = demoClusters.map((r) => r.id);
  if (clusterIds.length > 0) {
    await sql`DELETE FROM cluster_signals WHERE cluster_id = ANY(${clusterIds}::uuid[])`;
    await sql`DELETE FROM clusters WHERE id = ANY(${clusterIds}::uuid[])`;
    console.log(`  Deleted demo clusters: ${clusterIds.length}`);
  }

  const reports = await sql`
    DELETE FROM content_items
    WHERE title = ANY(${DEMO_REPORT_TITLES}::text[])
    RETURNING id
  `;
  console.log(`  Deleted demo reports: ${reports.length}`);

  const sources = await sql`
    DELETE FROM sources
    WHERE name = 'LifeOS Demo Source' OR url LIKE '%example.com%'
    RETURNING id
  `;
  console.log(`  Deleted demo sources: ${sources.length}`);

  await sql`
    DELETE FROM content_signal_links csl
    WHERE NOT EXISTS (SELECT 1 FROM signals s WHERE s.id = csl.signal_id)
       OR NOT EXISTS (SELECT 1 FROM content_items ci WHERE ci.id = csl.content_id)
  `.catch(() => {});

  const [{ live }] = await sql`
    SELECT COUNT(*)::int AS live FROM signals WHERE duplicate_of IS NULL
  `;
  const [{ sources: srcCount }] = await sql`SELECT COUNT(*)::int AS sources FROM sources`;
  console.log(`\n  Remaining live signals: ${live}`);
  console.log(`  Enabled sources in DB: ${srcCount}`);
  console.log("\n✓ Purge complete. Run: npm run ingest:run\n");
} catch (err) {
  console.error("Purge failed:", err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  await sql.end();
}
