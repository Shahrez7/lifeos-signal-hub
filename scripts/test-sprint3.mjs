/**
 * Sprint 3 entitlement smoke tests.
 * Usage: npm run test:sprint3  (server on :3001 required)
 */
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import postgres from "postgres";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.WEB_URL ?? "http://localhost:3001";

function loadEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!process.env[t.slice(0, eq).trim()]) process.env[t.slice(0, eq).trim()] = val;
  }
}

loadEnv(resolve(root, "apps/web/.env.local"));
loadEnv(resolve(root, ".env"));

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const results = [];

function pass(n, d) { results.push({ ok: true, n, d }); console.log(`  [OK] ${n}${d ? ` — ${d}` : ""}`); }
function fail(n, d) { results.push({ ok: false, n, d }); console.log(`  [FAIL] ${n}${d ? ` — ${d}` : ""}`); }

function parseCookies(res) {
  const jar = {};
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [pair] = c.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
  }
  return jar;
}

function cookieHeader(jar) {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
}

async function signup() {
  const email = `s3-${Date.now()}@lifeos-test.local`;
  const headers = { "Content-Type": "application/json", Origin: BASE };
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password: "TestPass123!", name: "S3 Test" }),
  });
  const cookies = parseCookies(res);
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, cookies, userId: body?.user?.id, email };
}

console.log("\n=== Sprint 3 test ===\n");

// Tables exist
for (const t of ["signal_views", "api_request_log"]) {
  const [{ ok }] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ${t}
    ) AS ok
  `;
  ok ? pass(`Table: ${t}`) : fail(`Table: ${t}`);
}

const { ok, cookies, userId, email } = await signup();
if (!ok || !userId) {
  fail("Sign up for tests");
  process.exit(1);
}
pass("Sign up for tests", email);

// Set user to starter plan
await sql`UPDATE user_profiles SET plan = 'starter', onboarding_completed = true WHERE user_id = ${userId}`;
pass("Set plan = starter");

// Watchlist limit: starter max 1
const h = { "Content-Type": "application/json", Origin: BASE, Cookie: cookieHeader(cookies) };
let r = await fetch(`${BASE}/api/watchlists`, { method: "POST", headers: h, body: JSON.stringify({ name: "WL 1" }) });
r.ok ? pass("Create 1st watchlist") : fail("Create 1st watchlist", String(r.status));

r = await fetch(`${BASE}/api/watchlists`, { method: "POST", headers: h, body: JSON.stringify({ name: "WL 2" }) });
r.status === 403 ? pass("Block 2nd watchlist (403)") : fail("Block 2nd watchlist", `status ${r.status}`);

// Signal view limit — create temp signals if needed, then seed 50 unique views
let signalIds = (await sql`SELECT id FROM signals LIMIT 55`).map((r) => r.id);
while (signalIds.length < 55) {
  const hash = `s3-test-${Date.now()}-${signalIds.length}`;
  const [row] = await sql`
    INSERT INTO signals (title, category, content_hash)
    VALUES (${"S3 test signal " + signalIds.length}, 'Agents'::signal_category, ${hash})
    RETURNING id
  `;
  signalIds.push(row.id);
}

const today = new Date().toISOString().slice(0, 10);
for (let i = 0; i < 50; i++) {
  await sql`
    INSERT INTO signal_views (user_id, signal_id, view_date)
    VALUES (${userId}, ${signalIds[i]}, ${today}::date)
    ON CONFLICT DO NOTHING
  `;
}
pass("Seed 50 unique signal views");

const feedHtml = await (await fetch(`${BASE}/app/feed`, { headers: { Cookie: cookieHeader(cookies) } })).text();
feedHtml.includes("/50") ? pass("Feed shows daily view counter") : fail("Feed shows daily view counter");

const blockedSig = signalIds[50];
const detail = await fetch(`${BASE}/app/signals/${blockedSig}`, { headers: { Cookie: cookieHeader(cookies) } });
const detailHtml = await detail.text();
detailHtml.includes("DAILY LIMIT") || detailHtml.includes("limit exceeded") ? pass("51st signal view blocked") : fail("51st signal view blocked");

// API: starter should get 403
const starterKey = `test-starter-key-s3-${Date.now()}`;
await sql`UPDATE user_profiles SET plan = 'starter', api_key = ${starterKey} WHERE user_id = ${userId}`;
r = await fetch(`${BASE}/api/v1/signals`, { headers: { Authorization: `Bearer ${starterKey}` } });
r.status === 403 ? pass("Starter API returns 403") : fail("Starter API returns 403", `status ${r.status}`);

// API: pro should work
const proKey = `test-pro-key-s3-${Date.now()}`;
await sql`UPDATE user_profiles SET plan = 'pro', api_key = ${proKey} WHERE user_id = ${userId}`;
r = await fetch(`${BASE}/api/v1/signals`, { headers: { Authorization: `Bearer ${proKey}` } });
r.ok ? pass("Pro API returns 200") : fail("Pro API returns 200", `status ${r.status}`);

await sql.end();

const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.\n`);
process.exit(failed.length ? 1 : 0);
