/**
 * Sprint 9 — run all staging smoke tests in sequence.
 * Usage: npm run test:staging  (server on :3001)
 */
import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[t.slice(0, eq).trim()]) process.env[t.slice(0, eq).trim()] = val;
  }
}

loadEnv(resolve(root, "apps/web/.env.local"));
loadEnv(resolve(root, ".env"));

const suites = [
  { name: "sprint0:check", cmd: "npm", args: ["run", "sprint0:check"] },
  { name: "test:sprint0-2", cmd: "npm", args: ["run", "test:sprint0-2"] },
  { name: "test:sprint3", cmd: "npm", args: ["run", "test:sprint3"] },
  { name: "test:sprint4", cmd: "npm", args: ["run", "test:sprint4"] },
  { name: "test:sprint5", cmd: "npm", args: ["run", "test:sprint5"] },
  { name: "test:sprint6", cmd: "npm", args: ["run", "test:sprint6"] },
  { name: "test:sprint7", cmd: "npm", args: ["run", "test:sprint7"] },
];

if (process.env.LEMONSQUEEZY_WEBHOOK_SECRET?.trim()) {
  suites.push({ name: "test:sprint1", cmd: "npm", args: ["run", "test:sprint1"] });
} else {
  console.log("\n  [SKIP] test:sprint1 — LEMONSQUEEZY_WEBHOOK_SECRET not set\n");
}

function runSuite({ name, cmd, args }) {
  return new Promise((resolvePromise) => {
    console.log(`\n──────── ${name} ────────\n`);
    const child = spawn(cmd, args, { cwd: root, stdio: "inherit", shell: true, env: process.env });
    child.on("close", (code) => resolvePromise({ name, ok: code === 0, code: code ?? 1 }));
  });
}

console.log("\n=== Staging QA (automated) ===\n");
console.log(`WEB_URL=${process.env.WEB_URL ?? "http://localhost:3001"}`);

const results = [];
for (let i = 0; i < suites.length; i++) {
  if (i > 0) await new Promise((r) => setTimeout(r, 2000));
  results.push(await runSuite(suites[i]));
}

const failed = results.filter((r) => !r.ok);
console.log("\n=== Summary ===\n");
for (const r of results) {
  console.log(`  ${r.ok ? "[OK]" : "[FAIL]"} ${r.name}`);
}
console.log(`\n${results.length - failed.length}/${results.length} suites passed\n`);

if (failed.length > 0) {
  console.log("See docs/qa-staging-checklist.md for manual follow-up.\n");
  process.exit(1);
}

console.log("All automated suites passed. Complete manual checks in docs/qa-staging-checklist.md §8.\n");
