import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import postgres from "postgres";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "http://localhost:3001";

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

const items = await sql`
  SELECT wi.watchlist_id, w.name, wi.signal_id
  FROM watchlist_items wi
  JOIN watchlists w ON w.id = wi.watchlist_id
  ORDER BY wi.added_at DESC LIMIT 10
`;
console.log("watchlist_items:", items);

const agents = await sql`SELECT id, title, category FROM signals WHERE category = 'Agents'::signal_category LIMIT 3`;
console.log("agent signals:", agents);

// Live onboarding test
const email = `debug-${Date.now()}@lifeos-test.local`;
const headers = { "Content-Type": "application/json", Origin: BASE };

let res = await fetch(`${BASE}/api/auth/sign-up/email`, {
  method: "POST",
  headers,
  body: JSON.stringify({ email, password: "TestPass123!", name: "Debug" }),
});
console.log("signup:", res.status);

const jar = {};
for (const c of res.headers.getSetCookie?.() ?? []) {
  const [pair] = c.split(";");
  const eq = pair.indexOf("=");
  jar[pair.slice(0, eq)] = pair.slice(eq + 1);
}
const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

res = await fetch(`${BASE}/api/onboarding`, {
  method: "POST",
  headers: { ...headers, Cookie: cookie },
  body: JSON.stringify({
    persona: "founder",
    interests: ["Agents"],
    watchlistName: "Debug WL",
    newsletterFreq: "weekly",
  }),
});
console.log("onboarding:", res.status, await res.text());

const wls = await fetch(`${BASE}/api/watchlists`, { headers: { Cookie: cookie } }).then((r) => r.json());
console.log("watchlists:", wls);

if (wls[0]) {
  const [{ c }] = await sql`SELECT COUNT(*)::int AS c FROM watchlist_items WHERE watchlist_id = ${wls[0].id}`;
  console.log("items in DB for watchlist:", c);
}

const sig = agents[0]?.id;
if (sig) {
  const detail = await fetch(`${BASE}/app/signals/${sig}`, { headers: { Cookie: cookie } });
  const html = await detail.text();
  console.log("detail status:", detail.status);
  console.log("FOR FOUNDERS:", html.includes("FOR FOUNDERS"));
  console.log("OPERATOR ACTION:", html.includes("OPERATOR ACTION"));
  const idx = html.indexOf("OPERATOR");
  console.log("snippet:", html.slice(idx, idx + 120));
}

await sql.end();
