/**
 * Sprint 1 Lemon Squeezy smoke tests.
 * Usage: npm run test:sprint1  (server on :3001 recommended)
 */
import crypto from "node:crypto";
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

function sign(body, secret) {
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

console.log("\n=== Sprint 1 test ===\n");

for (const col of ["lemon_customer_id", "lemon_subscription_id", "lemon_subscription_status", "lemon_portal_url"]) {
  const [{ ok }] = await sql`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_profiles' AND column_name = ${col}
    ) AS ok
  `;
  ok ? pass(`Column: ${col}`) : fail(`Column: ${col}`);
}

const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
if (!secret) {
  console.log("  [SKIP] Webhook HTTP tests — add LEMONSQUEEZY_WEBHOOK_SECRET to apps/web/.env.local (same value the server loads)\n");
}

const email = `s1-${Date.now()}@lifeos-test.local`;
const signUp = await fetch(`${BASE}/api/auth/sign-up/email`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ email, password: "TestPass123!", name: "S1 Test" }),
});
const body = await signUp.json().catch(() => ({}));
const userId = body?.user?.id;
if (!userId) {
  fail("Sign up for tests");
  await sql.end();
  process.exit(1);
}
pass("Sign up for tests", email);

await sql`UPDATE user_profiles SET plan = 'trial', onboarding_completed = true WHERE user_id = ${userId}`;

if (!secret) {
  await sql.end();
  const failed = results.filter((x) => !x.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed (webhook tests skipped).\n`);
  process.exit(failed.length ? 1 : 0);
}

const payload = {
  meta: {
    event_name: "subscription_created",
    custom_data: { user_id: userId, plan: "pro" },
  },
  data: {
    id: "sub-test-sprint1",
    attributes: {
      customer_id: 4242,
      variant_id: Number(process.env.LEMONSQUEEZY_VARIANT_PRO || "0"),
      status: "active",
      ends_at: null,
      urls: { customer_portal: "https://example.com/portal" },
    },
  },
};
const raw = JSON.stringify(payload);

let r = await fetch(`${BASE}/api/webhooks/lemonsqueezy`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Signature": "deadbeef" },
  body: raw,
});
r.status === 400 ? pass("Webhook rejects bad signature") : fail("Webhook rejects bad signature", `status ${r.status}`);

r = await fetch(`${BASE}/api/webhooks/lemonsqueezy`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Signature": sign(raw, secret) },
  body: raw,
});
r.ok ? pass("Webhook accepts valid signature") : fail("Webhook accepts valid signature", `status ${r.status}`);

const [profile] = await sql`
  SELECT plan, lemon_subscription_id, lemon_portal_url
  FROM user_profiles WHERE user_id = ${userId}
`;
profile?.plan === "pro" ? pass("Webhook sets plan = pro") : fail("Webhook sets plan = pro", `got ${profile?.plan}`);
profile?.lemon_subscription_id === "sub-test-sprint1" ? pass("Webhook stores subscription id") : fail("Webhook stores subscription id");
profile?.lemon_portal_url?.includes("portal") ? pass("Webhook stores portal URL") : fail("Webhook stores portal URL");

const expiredPayload = {
  ...payload,
  meta: { ...payload.meta, event_name: "subscription_expired" },
  data: {
    ...payload.data,
    attributes: { ...payload.data.attributes, status: "expired", ends_at: "2020-01-01T00:00:00.000000Z" },
  },
};
const expiredRaw = JSON.stringify(expiredPayload);
r = await fetch(`${BASE}/api/webhooks/lemonsqueezy`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Signature": sign(expiredRaw, secret) },
  body: expiredRaw,
});
r.ok ? pass("Expired webhook accepted") : fail("Expired webhook accepted", `status ${r.status}`);

const [after] = await sql`SELECT plan FROM user_profiles WHERE user_id = ${userId}`;
after?.plan === "starter" ? pass("Expired subscription downgrades to starter") : fail("Expired subscription downgrades to starter", `got ${after?.plan}`);

await sql.end();
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.\n`);
process.exit(failed.length ? 1 : 0);
