/**
 * Strip HTML/entities from existing signal summaries in Postgres.
 * Usage: node scripts/clean-signal-summaries.mjs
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

function cleanSignalText(input, maxLen = 1000) {
  if (!input) return "";
  let s = input;
  for (let i = 0; i < 2; i++) {
    s = s
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&apos;/gi, "'")
      .replace(/&nbsp;/gi, " ");
  }
  s = s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return maxLen > 0 ? s.slice(0, maxLen) : s;
}

loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, "apps/web/.env.local"));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });

try {
  const rows = await sql`SELECT id, summary_raw FROM signals WHERE summary_raw IS NOT NULL`;
  let updated = 0;
  for (const row of rows) {
    const cleaned = cleanSignalText(row.summary_raw, 1000);
    if (cleaned !== row.summary_raw) {
      await sql`UPDATE signals SET summary_raw = ${cleaned} WHERE id = ${row.id}`;
      updated++;
    }
  }
  console.log(`Cleaned ${updated} / ${rows.length} summaries`);
} finally {
  await sql.end();
}
