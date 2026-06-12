/**
 * Sprint 7 growth & polish smoke tests.
 * Usage: npm run db:migrate:public-sample && npm run test:sprint7
 * Requires server on :3001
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

console.log("\n=== Sprint 7 test ===\n");

// Migration column exists
const col = await sql`
  SELECT column_name FROM information_schema.columns
  WHERE table_name = 'signals' AND column_name = 'is_public_sample'
`;
col.length > 0 ? pass("is_public_sample column") : fail("is_public_sample column", "run npm run db:migrate:public-sample");

// Seed signals + cluster + public sample
const [src] = await sql`SELECT id FROM sources LIMIT 1`;
if (!src) {
  fail("Need at least one source row");
  await sql.end();
  process.exit(1);
}

const tag = `s7-${Date.now()}`;
const [sigA] = await sql`
  INSERT INTO signals (source_id, title, summary_raw, category, content_hash, is_public_sample)
  VALUES (${src.id}, ${`S7 Sample Alpha ${tag}`}, 'Curated homepage sample', 'LLMs', ${tag + '-a'}, true)
  RETURNING id
`;
const [sigB] = await sql`
  INSERT INTO signals (source_id, title, summary_raw, category, content_hash, is_public_sample)
  VALUES (${src.id}, ${`S7 Sample Beta ${tag}`}, 'Second curated sample', 'Agents', ${tag + '-b'}, true)
  RETURNING id
`;
const [sigKw] = await sql`
  INSERT INTO signals (source_id, title, summary_raw, category, content_hash)
  VALUES (${src.id}, ${`Generic signal ${tag}`}, 'Unrelated filler', 'OSS', ${tag + '-f'})
  RETURNING id
`;
const [sigMatch] = await sql`
  INSERT INTO signals (source_id, title, summary_raw, category, content_hash)
  VALUES (${src.id}, ${`Anthropic releases ${tag}`}, 'Keyword match test', 'LLMs', ${tag + '-anthropic'})
  RETURNING id
`;

for (const id of [sigA.id, sigB.id, sigKw.id, sigMatch.id]) {
  await sql`
    INSERT INTO signal_scores (signal_id, scorer, score)
    VALUES (${id}, 'lifeos-v1', 80)
    ON CONFLICT (signal_id, scorer) DO UPDATE SET score = 80
  `.catch(() =>
    sql`INSERT INTO signal_scores (signal_id, scorer, score) VALUES (${id}, 'lifeos-v1', 80)`,
  );
}

const [cluster] = await sql`
  INSERT INTO clusters (label, week_iso, momentum, velocity_pct, signal_count, description)
  VALUES (${`S7 Cluster ${tag}`}, '2026-W20', 'rising', 42, 3, 'Test cluster')
  RETURNING id
`;
pass("Seed test data", tag);

// Public pages
const home = await fetch(`${BASE}/`);
const homeHtml = await home.text();
home.ok && homeHtml.includes(`S7 Sample Alpha ${tag}`) ? pass("Homepage shows curated sample") : fail("Homepage shows curated sample");

const feed = await fetch(`${BASE}/feed`);
const feedHtml = await feed.text();
feed.ok ? pass("Public feed loads") : fail("Public feed loads", String(feed.status));
feedHtml.includes('data-testid="public-upgrade-card"') ? pass("Upgrade card on feed") : fail("Upgrade card on feed");
feedHtml.includes('data-testid="trending-clusters-sidebar"') ? pass("Trending clusters sidebar") : fail("Trending clusters sidebar");
feedHtml.includes(`S7 Cluster ${tag}`) || feedHtml.includes("TRENDING_CLUSTERS")
  ? pass("Sidebar cluster content")
  : fail("Sidebar cluster content", "no clusters in DB or not rendered");

// Shared watchlist public
const email = `s7-${Date.now()}@lifeos-test.local`;
const signUp = await fetch(`${BASE}/api/auth/sign-up/email`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ email, password: "TestPass123!", name: "S7 User" }),
});
const signBody = await signUp.json().catch(() => ({}));
const userId = signBody?.user?.id;
const signUpCookies = parseCookies(signUp);
if (!userId) {
  fail("Create test user");
} else {
  pass("Create test user");
  const [wl] = await sql`
    INSERT INTO watchlists (user_id, name, is_shared, share_token)
    VALUES (${userId}, ${`S7 WL ${tag}`}, true, ${tag + "-share"})
    RETURNING id
  `;
  await sql`INSERT INTO watchlist_items (watchlist_id, signal_id) VALUES (${wl.id}, ${sigA.id})`;
  const shared = await fetch(`${BASE}/watchlists/shared/${tag}-share`);
  shared.ok && (await shared.text()).includes(`S7 WL ${tag}`)
    ? pass("Shared watchlist public route")
    : fail("Shared watchlist public route", String(shared.status));
}

// Keyword boost via authenticated feed
if (userId) {
  await sql`DELETE FROM user_interests WHERE user_id = ${userId}`;
  await sql`INSERT INTO user_interests (user_id, kind, value) VALUES (${userId}, 'keyword', 'Anthropic')`;
  await sql`UPDATE user_profiles SET onboarding_completed = true WHERE user_id = ${userId}`;

  const cookieHeader = Object.entries(signUpCookies).map(([k, v]) => `${k}=${v}`).join("; ");
  const appFeed = await fetch(`${BASE}/app/feed`, { headers: { Cookie: cookieHeader } });
  const appHtml = await appFeed.text();
  if (appFeed.ok && appHtml.includes(`Anthropic releases ${tag}`)) {
    pass("Keyword-boosted signal in app feed");
  } else {
    fail("Keyword-boosted signal in app feed", String(appFeed.status));
  }
}

// Invite page public
const invite = await fetch(`${BASE}/invite/${tag}-invite`);
invite.ok && (await invite.text()).includes("TEAM INVITATION") ? pass("Team invite page public") : fail("Team invite page");

// Cleanup
await sql`DELETE FROM watchlist_items WHERE watchlist_id IN (SELECT id FROM watchlists WHERE share_token = ${tag + "-share"})`;
await sql`DELETE FROM watchlists WHERE share_token = ${tag + "-share"}`;
await sql`DELETE FROM user_interests WHERE user_id = ${userId}`;
await sql`DELETE FROM cluster_signals WHERE cluster_id = ${cluster.id}`.catch(() => {});
await sql`DELETE FROM clusters WHERE id = ${cluster.id}`;
await sql`DELETE FROM signal_scores WHERE signal_id IN (${sigA.id}, ${sigB.id}, ${sigKw.id}, ${sigMatch.id})`;
await sql`DELETE FROM signals WHERE id IN (${sigA.id}, ${sigB.id}, ${sigKw.id}, ${sigMatch.id})`;

await sql.end();

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed\n`);
process.exit(failed > 0 ? 1 : 0);
