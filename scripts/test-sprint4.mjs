/**
 * Sprint 4 signal detail smoke tests.
 * Usage: npm run test:sprint4  (server on :3001 required)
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
const pass = (n, d) => { results.push({ ok: true, n, d }); console.log(`  [OK] ${n}${d ? ` — ${d}` : ""}`); };
const fail = (n, d) => { results.push({ ok: false, n, d }); console.log(`  [FAIL] ${n}${d ? ` — ${d}` : ""}`); };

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

console.log("\n=== Sprint 4 test ===\n");

const email = `s4-${Date.now()}@lifeos-test.local`;
const signUp = await fetch(`${BASE}/api/auth/sign-up/email`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ email, password: "TestPass123!", name: "S4 Test" }),
});
const body = await signUp.json().catch(() => ({}));
const userId = body?.user?.id;
const cookies = parseCookies(signUp);
if (!userId) {
  fail("Sign up");
  await sql.end();
  process.exit(1);
}
pass("Sign up", email);

const h = { Origin: BASE, Cookie: cookieHeader(cookies) };

await sql`
  UPDATE user_profiles SET plan = 'pro', onboarding_completed = true WHERE user_id = ${userId}
`;

// Seed cluster + signals
const weekIso = `S4-${Date.now()}`;
let cluster = await sql`
  SELECT id FROM clusters WHERE label = 'S4 Test Cluster' AND week_iso = ${weekIso} LIMIT 1
`.then((r) => r[0]);
if (!cluster) {
  [cluster] = await sql`
    INSERT INTO clusters (label, week_iso, momentum, velocity_pct, signal_count, description)
    VALUES ('S4 Test Cluster', ${weekIso}, 'rising', 42, 4, 'Automated sprint 4 test cluster')
    RETURNING id
  `;
}

const signalIds = [];
for (let i = 0; i < 4; i++) {
  const hash = `s4-test-${Date.now()}-${i}`;
  const [sig] = await sql`
    INSERT INTO signals (title, category, summary_raw, content_hash, published_at)
    VALUES (
      ${`S4 related signal ${i}`},
      'Agents'::signal_category,
      ${"Summary for sprint 4 test signal " + i},
      ${hash},
      NOW() - (${i} || ' days')::interval
    )
    RETURNING id
  `;
  signalIds.push(sig.id);
  await sql`
    INSERT INTO cluster_signals (cluster_id, signal_id, distance)
    VALUES (${cluster.id}, ${sig.id}, ${0.1 + i * 0.05})
    ON CONFLICT DO NOTHING
  `;
}

const mainId = signalIds[0];
pass("Seed cluster + signals", `${signalIds.length} signals`);

// Watchlist for add-to-watchlist UI
const [wl] = await sql`
  INSERT INTO watchlists (user_id, name) VALUES (${userId}, ${"S4 Test WL"}) RETURNING id
`;
pass("Seed watchlist");

const detailRes = await fetch(`${BASE}/app/signals/${mainId}`, { headers: h });
const detailHtml = await detailRes.text();
detailRes.ok ? pass("Signal detail page loads") : fail("Signal detail page loads", String(detailRes.status));

detailHtml.includes("RELATED SIGNALS") ? pass("Detail shows related signals section") : fail("Detail shows related signals section");
detailHtml.includes("S4 related signal 1") ? pass("Related signal listed") : fail("Related signal listed");
detailHtml.includes("TREND CLUSTER") ? pass("Detail shows trend cluster link") : fail("Detail shows trend cluster link");
detailHtml.includes("TIMELINE") ? pass("Detail shows timeline section") : fail("Detail shows timeline section");
detailHtml.includes("Save") && detailHtml.includes("Add to watchlist") ? pass("Detail shows save + watchlist actions") : fail("Detail shows save + watchlist actions");

const trendsRes = await fetch(`${BASE}/app/trends?cluster=${cluster.id}`, { headers: h });
const trendsHtml = await trendsRes.text();
trendsRes.ok ? pass("Trends page with cluster param loads") : fail("Trends page with cluster param loads", String(trendsRes.status));
trendsHtml.includes("S4 Test Cluster") ? pass("Trends highlights cluster label") : fail("Trends highlights cluster label");
trendsHtml.includes(`cluster-${cluster.id}`) ? pass("Trends cluster anchor id present") : fail("Trends cluster anchor id present");

let r = await fetch(`${BASE}/api/signals/${mainId}/save`, { method: "POST", headers: { ...h, "Content-Type": "application/json" } });
r.ok ? pass("Save signal API") : fail("Save signal API", String(r.status));

const [{ ok: saved }] = await sql`
  SELECT EXISTS (SELECT 1 FROM saved_signals WHERE user_id = ${userId} AND signal_id = ${mainId}) AS ok
`;
saved ? pass("Signal persisted in saved_signals") : fail("Signal persisted in saved_signals");

r = await fetch(`${BASE}/api/watchlists/${wl.id}/signals`, {
  method: "POST",
  headers: { ...h, "Content-Type": "application/json" },
  body: JSON.stringify({ signalId: mainId }),
});
r.ok ? pass("Add to watchlist API") : fail("Add to watchlist API", String(r.status));

const savedPage = await (await fetch(`${BASE}/app/saved`, { headers: h })).text();
savedPage.includes(mainId) || savedPage.includes("S4 related signal 0")
  ? pass("Saved page lists saved signal")
  : fail("Saved page lists saved signal");

await sql.end();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.\n`);
process.exit(failed.length ? 1 : 0);
