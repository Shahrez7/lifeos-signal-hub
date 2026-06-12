/**
 * Remove duplicate rows in sources (same kind+url), re-point signals to kept row.
 * Usage: node scripts/dedupe-sources.mjs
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

loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, "apps/web/.env.local"));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });

try {
  const dupes = await sql`
    SELECT kind, url, array_agg(id ORDER BY created_at) AS ids
    FROM sources
    GROUP BY kind, url
    HAVING COUNT(*) > 1
  `;
  let removed = 0;
  for (const g of dupes) {
    const [keep, ...drop] = g.ids;
    for (const id of drop) {
      await sql`UPDATE signals SET source_id = ${keep} WHERE source_id = ${id}`;
      await sql`DELETE FROM sources WHERE id = ${id}`;
      removed++;
    }
  }
  console.log(`Removed ${removed} duplicate source rows (${dupes.length} groups)`);
} finally {
  await sql.end();
}
