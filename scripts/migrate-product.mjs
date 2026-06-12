/**
 * Apply Phase B product DDL used by apps/web Drizzle schema (idempotent passes).
 *
 * Applies: drizzle/0005_phase_b_product.sql → 0006_entitlements.sql → 0007_lemonsqueezy.sql
 * Usage: npm run db:migrate:product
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
  console.error("DATABASE_URL not set");
  process.exit(1);
}

const sqlFiles = [
  "drizzle/0005_phase_b_product.sql",
  // Sprint 3: signal_views + api_request_log (feed quotas, API logging)
  "drizzle/0006_entitlements.sql",
  // Sprint 1: lemon_* cols on user_profiles
  "drizzle/0007_lemonsqueezy.sql",
  "drizzle/0010_trial_3day_restrictions.sql",
];

const sql = postgres(url, { max: 1 });

try {
  for (const rel of sqlFiles) {
    const sqlPath = resolve(root, rel);
    const ddl = readFileSync(sqlPath, "utf8");
    await sql.unsafe(ddl);
    console.log(`OK: Applied ${rel}`);
  }
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  await sql.end();
}
