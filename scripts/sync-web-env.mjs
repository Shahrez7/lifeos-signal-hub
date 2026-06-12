import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseEnv(path) {
  const env = {};
  if (!existsSync(path)) return env;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[t.slice(0, eq).trim()] = val;
  }
  return env;
}

const rootEnv = parseEnv(resolve(root, ".env"));
const secret = rootEnv.BETTER_AUTH_SECRET ?? "";

const content = `# apps/web local env — Better Auth (secret synced from root .env)
DATABASE_URL="postgresql://lifeos:lifeos@localhost:5432/lifeos"
BETTER_AUTH_SECRET=${secret}
BETTER_AUTH_URL=http://localhost:3001
NEXT_PUBLIC_APP_URL=http://localhost:3001
`;

writeFileSync(resolve(root, "apps/web/.env.local"), content);
console.log(`Updated apps/web/.env.local (BETTER_AUTH_SECRET length=${secret.length})`);
