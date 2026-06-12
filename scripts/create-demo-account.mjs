/**
 * Create (or upgrade) a demo / test account on the **product app** Postgres with
 * Enterprise entitlements (`plan_entitlements`: unlimited feed, API quota, ops + scores + exports + team).
 *
 * Credentials default to DEMO_EMAIL=testuser@gmail.com DEMO_PASSWORD=testuser123
 *
 * Usage:
 *   npm run create-demo-account
 *
 * Preferred: Next product app reachable at WEB_URL (sign-up triggers Better Auth hooks).
 * If the HTTP sign-up fails (server down / timeout), inserts `user` + `account` directly (same hashing as Better Auth).
 *
 * Optional env:
 *   WEB_URL=https://lifeoscore.ai      (default http://localhost:3001)
 *   DEMO_EMAIL=testuser@gmail.com
 *   DEMO_PASSWORD=testuser123
 *   DEMO_NAME=Test User
 */
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { randomUUID, randomFillSync } from "crypto";
import postgres from "postgres";
import { hashPassword } from "better-auth/crypto";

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

loadEnv(resolve(root, "apps/web/.env.local"));
loadEnv(resolve(root, ".env"));

const BASE = process.env.WEB_URL ?? "http://localhost:3001";
const DEMO_EMAIL = (process.env.DEMO_EMAIL ?? "testuser@gmail.com").trim().toLowerCase();
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "testuser123";
const DEMO_NAME = process.env.DEMO_NAME ?? "Test User";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });

async function findUserByEmail(email) {
  const [row] = await sql`SELECT id, email, name FROM "user" WHERE email = ${email} LIMIT 1`;
  return row ?? null;
}

const AUTH_ID_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Match Better Auth default user id shape (~32 alphanumeric). */
function randomAuthUserId(length = 32) {
  const buf = Buffer.allocUnsafe(length);
  randomFillSync(buf);
  let s = "";
  for (let i = 0; i < length; i++) {
    s += AUTH_ID_CHARS[buf[i] % AUTH_ID_CHARS.length];
  }
  return s;
}

async function signupViaAuth() {
  try {
    const ctl = typeof AbortSignal !== "undefined" && AbortSignal.timeout
      ? AbortSignal.timeout(20_000)
      : undefined;
    const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        name: DEMO_NAME,
      }),
      signal: ctl,
    });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body, netError: null };
  } catch (netError) {
    return { ok: false, status: 0, body: {}, netError };
  }
}

async function setCredentialPassword(userId) {
  const hash = await hashPassword(DEMO_PASSWORD);
  const rows = await sql`
    UPDATE account
    SET password = ${hash}, "updatedAt" = now()
    WHERE "userId" = ${userId} AND "providerId" = 'credential'
    RETURNING id
  `;
  if (rows.length) {
    console.log("Credential password set (better-auth-compatible hash).");
    return;
  }
  const acctRowId = randomAuthUserId();
  await sql`
    INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
    VALUES (${acctRowId}, ${userId}, 'credential', ${userId}, ${hash}, now(), now())
  `;
  console.log("Inserted credential account + password.");
}

async function createUserViaDatabase() {
  const uid = randomAuthUserId();
  const acctRowId = randomAuthUserId();
  const hash = await hashPassword(DEMO_PASSWORD);

  await sql`
    INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES (${uid}, ${DEMO_NAME}, ${DEMO_EMAIL}, false, now(), now())
  `;

  await sql`
    INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
    VALUES (${acctRowId}, ${uid}, 'credential', ${uid}, ${hash}, now(), now())
  `;

  console.log("Inserted user + credential directly into Postgres (no HTTP).");
  return uid;
}

async function upgradeToEnterprise(userId) {
  const apiKey = `ls_demo_${randomUUID().replace(/-/g, "")}`;

  await sql`
    INSERT INTO user_profiles (user_id, persona, plan, onboarding_completed, newsletter_frequency, api_key)
    VALUES (${userId}, 'founder', 'enterprise', true, 'weekly', ${apiKey})
    ON CONFLICT (user_id) DO UPDATE SET
      persona = 'founder',
      plan = 'enterprise',
      trial_ends_at = NULL,
      onboarding_completed = true,
      newsletter_frequency = 'weekly',
      api_key = COALESCE(user_profiles.api_key, EXCLUDED.api_key)
  `;

  const interests = ["Infrastructure", "Agents", "Enterprise", "LLMs"];
  for (const value of interests) {
    await sql`
      INSERT INTO user_interests (user_id, kind, value)
      VALUES (${userId}, 'category', ${value})
      ON CONFLICT (user_id, kind, value) DO NOTHING
    `;
  }

  const [existingWatchlist] = await sql`
    SELECT id FROM watchlists WHERE user_id = ${userId} LIMIT 1
  `;

  if (!existingWatchlist) {
    await sql`
      INSERT INTO watchlists (user_id, name)
      VALUES (${userId}, 'Client Demo Watchlist')
    `;
  }

  const [profile] = await sql`
    SELECT plan, onboarding_completed, api_key
    FROM user_profiles
    WHERE user_id = ${userId}
  `;

  return { apiKey: profile?.api_key ?? apiKey, profile };
}

console.log("\n=== LifeOS demo account ===\n");
console.log(`App URL:  ${BASE}`);
console.log(`Email:    ${DEMO_EMAIL}`);
console.log(`Password: ${DEMO_PASSWORD}`);
console.log("");

let userId;

const existing = await findUserByEmail(DEMO_EMAIL);
if (existing) {
  userId = existing.id;
  console.log(`Account already exists (${existing.email}) — Enterprise + login password`);
  if (existing.name !== DEMO_NAME) {
    await sql`UPDATE "user" SET name = ${DEMO_NAME}, "updatedAt" = now() WHERE id = ${userId}`;
  }
  await setCredentialPassword(userId);
} else {
  console.log(`Trying Better Auth sign-up (${BASE})…`);
  const { ok, status, body, netError } = await signupViaAuth();
  userId = body?.user?.id;

  if (ok && userId) {
    console.log("Account created via HTTP.");
  } else if (!ok && netError) {
    console.warn(`Sign-up unreachable (${netError.message ?? netError}). Using direct Postgres insert…`);
    try {
      userId = await createUserViaDatabase();
    } catch (e) {
      if (String(e.message ?? e).includes("unique") || String(e.code) === "23505") {
        const row = await findUserByEmail(DEMO_EMAIL);
        if (row) userId = row.id;
      }
      if (!userId) throw e;
      console.warn("Caught race on email — continuing with existing user.");
    }
  } else {
    const raced = await findUserByEmail(DEMO_EMAIL);
    if (raced) {
      userId = raced.id;
      console.log("User exists (Better Auth declined duplicate email) — syncing password.");
    } else if (status === 422 || status === 409) {
    const racedOn422 = await findUserByEmail(DEMO_EMAIL);
    if (racedOn422) {
      userId = racedOn422.id;
      console.log("Sign-up declined — linking to existing auth user.");
    } else {
      console.warn(`Sign-up declined (${status}). Trying direct Postgres insert…`);
      try {
        userId = await createUserViaDatabase();
      } catch (insErr) {
        if (insErr.code === "23505" || String(insErr.message ?? "").toLowerCase().includes("unique")) {
          userId = (await findUserByEmail(DEMO_EMAIL))?.id;
        }
        if (!userId) throw insErr;
      }
    }
    } else {
      console.error(`Sign-up failed (${status ?? "?"}):`, body);
      process.exit(1);
    }
  }

  if (!userId) {
    const fallback = await findUserByEmail(DEMO_EMAIL);
    userId = fallback?.id;
  }
  if (!userId) {
    console.error("Could not resolve user id after sign-up.");
    process.exit(1);
  }

  await setCredentialPassword(userId);
}

const { apiKey, profile } = await upgradeToEnterprise(userId);

console.log("\n✓ Demo account ready\n");
console.log("  Plan:       Enterprise (max tier)");
console.log(`  Onboarding: ${profile?.onboarding_completed ? "complete" : "incomplete"}`);
console.log(`  Sign in:    ${BASE}/sign-in`);
console.log(`  Dashboard:  ${BASE}/app/feed`);
console.log(`  API key:    ${apiKey}`);
console.log("\nShare with client:");
console.log(`  Email:    ${DEMO_EMAIL}`);
console.log(`  Password: ${DEMO_PASSWORD}`);
console.log("\nChange the password after the meeting if this account stays active.\n");

await sql.end();
