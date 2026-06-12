/**
 * Sprint 6 analytics & referrals smoke tests.
 * Usage: npm run test:sprint6  (server on :3001)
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

async function signUpEmail(email, name, extraHeaders = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE, ...extraHeaders },
      body: JSON.stringify({ email, password: "TestPass123!", name }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok || res.status !== 429) return { res, body };
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  return { res: { ok: false, status: 429 }, body: {} };
}

console.log("\n=== Sprint 6 test ===\n");

// Referrer user
const refEmail = `s6-ref-${Date.now()}@lifeos-test.local`;
const { res: refSignUp, body: refBody } = await signUpEmail(refEmail, "S6 Referrer");
const referrerId = refBody?.user?.id;
if (!referrerId) {
  fail("Create referrer user");
  await sql.end();
  process.exit(1);
}
pass("Create referrer user", referrerId);

// Capture referral cookie
let jar = {};
const cap = await fetch(`${BASE}/api/referrals/capture`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ referrerId }),
});
for (const c of cap.headers.getSetCookie?.() ?? []) {
  const [pair] = c.split(";");
  const eq = pair.indexOf("=");
  if (eq > 0) jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
}
cap.ok ? pass("Referral capture API") : fail("Referral capture API", String(cap.status));

// Referred user signs up with cookie
const referredEmail = `s6-refd-${Date.now()}@lifeos-test.local`;
const cookieHeader = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
const { res: signUp, body: signBody } = await signUpEmail(referredEmail, "S6 Referred", { Cookie: cookieHeader });
const referredId = signBody?.user?.id;
if (!referredId && !signUp.ok) {
  fail("Referred user sign up", `${signUp.status} ${JSON.stringify(signBody).slice(0, 120)}`);
}
jar = { ...jar, ...parseCookies(signUp) };
if (!referredId) {
  fail("Referred user sign up");
} else {
  pass("Referred user sign up", referredEmail);

  const claim = await fetch(`${BASE}/api/referrals/claim`, {
    method: "POST",
    headers: { Origin: BASE, Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") },
  });
  const claimBody = await claim.json().catch(() => ({}));
  claimBody.linked ? pass("Referral claim links users") : fail("Referral claim links users", JSON.stringify(claimBody));

  const [row] = await sql`
    SELECT referrer_id, referred_id FROM referrals WHERE referred_id = ${referredId}
  `;
  row?.referrer_id === referrerId ? pass("Referrals table row") : fail("Referrals table row");
}

// Analytics wiring (page loads)
await sql`UPDATE user_profiles SET plan = 'pro', onboarding_completed = true WHERE user_id = ${referredId ?? referrerId}`;
const h = { Origin: BASE, Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") };

let signalId = (await sql`SELECT id FROM signals LIMIT 1`)[0]?.id;
if (!signalId) {
  const hash = `s6-${Date.now()}`;
  signalId = (await sql`
    INSERT INTO signals (title, category, content_hash)
    VALUES ('S6 test signal', 'Agents'::signal_category, ${hash})
    RETURNING id
  `)[0].id;
}

const detailHtml = await (await fetch(`${BASE}/app/signals/${signalId}`, { headers: h })).text();
detailHtml.includes("Save") ? pass("Signal detail still renders with analytics") : fail("Signal detail renders");

const settingsHtml = await (await fetch(`${BASE}/app/settings/newsletter`, { headers: h })).text();
settingsHtml.includes("Send preview") ? pass("Newsletter settings intact") : fail("Newsletter settings");

await sql.end();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.\n`);
process.exit(failed.length ? 1 : 0);
