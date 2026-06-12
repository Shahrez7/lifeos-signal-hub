/**
 * Sprint 0 verification: DB connectivity, core tables, product tables, signal count.
 * Usage: node scripts/sprint0-check.mjs
 * Loads DATABASE_URL from apps/web/.env.local or root .env
 */
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import postgres from "postgres";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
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

loadEnvFile(resolve(root, "apps/web/.env.local"));
loadEnvFile(resolve(root, ".env"));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("FAIL: DATABASE_URL not set. Add it to apps/web/.env.local or .env");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });

const checks = [];

async function tableExists(name) {
  const [row] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ${name}
    ) AS ok
  `;
  return Boolean(row?.ok);
}

try {
  await sql`SELECT 1`;
  checks.push({ name: "PostgreSQL connection", ok: true });

  const engineTables = ["signals", "sources", "signal_scores", "content_items", "clusters"];
  for (const t of engineTables) {
    const ok = await tableExists(t);
    checks.push({ name: `Engine table: ${t}`, ok });
  }

  const productTables = [
    "user_profiles",
    "plan_entitlements",
    "watchlists",
    "saved_signals",
    "signal_views",
    "api_request_log",
  ];
  for (const t of productTables) {
    const ok = await tableExists(t);
    checks.push({ name: `Product table: ${t}`, ok, hint: !ok ? "Run: npm run db:migrate:product" : undefined });
  }

  const [{ ok: lemonColsOk }] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_profiles' AND column_name = 'lemon_customer_id'
    ) AS ok
  `;
  checks.push({
    name: "user_profiles Lemon Squeezy columns (matches Drizzle schema)",
    ok: Boolean(lemonColsOk),
    hint: !lemonColsOk ? "Run: npm run db:migrate:product (or npm run db:migrate:lemonsqueezy)" : undefined,
  });

  const [{ count: signalCount }] = await sql`SELECT COUNT(*)::int AS count FROM signals`;
  checks.push({
    name: `Signals in database (${signalCount})`,
    ok: signalCount > 0,
    hint: signalCount === 0 ? "Start Docker + ingest from internal dashboard, or ask lead for a DB dump" : undefined,
  });

  const authSecret = process.env.BETTER_AUTH_SECRET ?? "";
  const authOk = authSecret.length >= 16 && !authSecret.includes("REPLACE_ME");
  checks.push({
    name: "Better Auth secret configured",
    ok: authOk,
    hint: !authOk ? "Set BETTER_AUTH_SECRET in apps/web/.env.local (copy from root .env)" : undefined,
  });

  const authTables = ["user", "session"];
  for (const t of authTables) {
    const ok = await tableExists(t);
    checks.push({ name: `Auth table: ${t}`, ok, hint: !ok ? "Run internal migrations or share DB with engine" : undefined });
  }

  console.log("\n=== Sprint 0 check ===\n");
  let failed = 0;
  for (const c of checks) {
    const icon = c.ok ? "OK" : "FAIL";
    console.log(`  [${icon}] ${c.name}`);
    if (c.hint && !c.ok) console.log(`         → ${c.hint}`);
    if (!c.ok) failed++;
  }
  console.log("");
  if (failed === 0) {
    console.log("All checks passed. Run: npm run dev:web\n");
    process.exit(0);
  } else {
    console.log(`${failed} check(s) need attention.\n`);
    process.exit(1);
  }
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error("\nFAIL: Could not reach PostgreSQL.");
  console.error(`  ${msg}`);
  console.error("\n  Start Docker Desktop, then: npm run docker:up");
  console.error("  Or point DATABASE_URL at a remote/staging database.\n");
  process.exit(1);
} finally {
  await sql.end();
}
