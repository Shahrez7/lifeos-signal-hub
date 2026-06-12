/**
 * Engine / intelligence DDL missing from product-only deploys.
 * Applies: 0004 (entity graph) → 0011 (signals column) → 0009 (entity trends).
 *
 * Usage: npm run db:migrate:engine-schema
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
  "drizzle/0003_phase4_agents.sql",
  "drizzle/0004_phase5_intelligence.sql",
  "drizzle/0011_signals_entity_assigned_at.sql",
  "drizzle/0009_entity_trends.sql",
];

const sql = postgres(url, { max: 1 });

try {
  for (const rel of sqlFiles) {
    const ddl = readFileSync(resolve(root, rel), "utf8");
    await sql.unsafe(ddl);
    console.log(`OK: Applied ${rel}`);
  }
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  await sql.end();
}
