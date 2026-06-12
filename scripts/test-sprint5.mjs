/**
 * Sprint 5 reports & newsletter smoke tests.
 * Usage: npm run test:sprint5  (server on :3001)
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

console.log("\n=== Sprint 5 test ===\n");

const [report] = await sql`
  INSERT INTO content_items (type, title, status, body_md, week_iso, published_at)
  VALUES (
    'newsletter'::content_type,
    ${"S5 Test Newsletter " + Date.now()},
    'published'::content_status,
    ${"# Sprint 5 test\n\nThis is a preview body for automated tests."},
    '2026-W20',
    NOW()
  )
  RETURNING id, title
`;
pass("Seed published newsletter", report.title);

const listRes = await fetch(`${BASE}/reports`);
const listHtml = await listRes.text();
listRes.ok ? pass("Public /reports loads") : fail("Public /reports loads", String(listRes.status));
listHtml.includes(report.title) ? pass("Public list shows report") : fail("Public list shows report");

const detailRes = await fetch(`${BASE}/reports/${report.id}`);
const detailHtml = await detailRes.text();
detailRes.ok ? pass("Public /reports/[id] loads") : fail("Public /reports/[id] loads", String(detailRes.status));
detailHtml.includes("PREVIEW") || detailHtml.includes("Upgrade") ? pass("Public detail gated for visitor") : fail("Public detail gated for visitor");

const email = `s5-${Date.now()}@lifeos-test.local`;
async function trySignUp() {
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ email, password: "TestPass123!", name: "S5 Test" }),
  });
  const body = await res.json().catch(() => ({}));
  return { res, body, cookies: parseCookies(res) };
}
let { res: signUp, body: signBody, cookies } = await trySignUp();
for (let attempt = 0; !signUp.ok && signUp.status === 429 && attempt < 3; attempt++) {
  await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  ({ res: signUp, body: signBody, cookies } = await trySignUp());
}
const userId = signBody?.user?.id;
if (!userId) {
  fail("Sign up", `${signUp.status} ${JSON.stringify(signBody).slice(0, 120)}`);
} else {
  pass("Sign up", email);
  await sql`UPDATE user_profiles SET plan = 'pro', onboarding_completed = true WHERE user_id = ${userId}`;

  const h = { Origin: BASE, Cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; ") };
  const proDetail = await (await fetch(`${BASE}/reports/${report.id}`, { headers: h })).text();
  proDetail.includes("FULL EDITION") || proDetail.includes("Sprint 5 test")
    ? pass("Pro user sees full report on public page")
    : fail("Pro user sees full report on public page");

  const previewRes = await fetch(`${BASE}/api/newsletter/preview`, {
    method: "POST",
    headers: { ...h, "Content-Type": "application/json" },
    body: JSON.stringify({ reportId: report.id }),
  });
  if (!process.env.RESEND_API_KEY) {
    previewRes.status === 503 ? pass("Preview API without Resend returns 503") : fail("Preview API without Resend", String(previewRes.status));
  } else {
    previewRes.ok ? pass("Preview API sends with Resend configured") : fail("Preview API sends", `${previewRes.status} ${await previewRes.text()}`);
  }

  const settingsHtml = await (await fetch(`${BASE}/app/settings/newsletter`, { headers: h })).text();
  settingsHtml.includes("Send preview to my email") ? pass("Newsletter settings has preview button") : fail("Newsletter settings has preview button");
}

await sql.end();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.\n`);
process.exit(failed.length ? 1 : 0);
