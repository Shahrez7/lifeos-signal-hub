import fs from "fs";
import path from "path";

const root = "e:/LifeOS/apps/web/src";

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      walk(p);
    } else if (/\.(ts|tsx)$/.test(name)) {
      let t = fs.readFileSync(p, "utf8");
      if (!t.includes("@clerk")) continue;
      const posix = p.replace(/\\/g, "/");
      const isApi = posix.includes("/api/");
      let n = t;
      n = n.replace(
        /import \{ auth \} from "@clerk\/nextjs\/server";/g,
        isApi
          ? 'import { requireApiSession } from "@/lib/auth/session";'
          : 'import { requireSession } from "@/lib/auth/session";',
      );
      n = n.replace(
        /import \{ auth, currentUser \} from "@clerk\/nextjs\/server";/g,
        'import { requireSession } from "@/lib/auth/session";',
      );
      n = n.replace(
        /  const \{ userId \} = await auth\(\);\r?\n  if \(!userId\) return NextResponse\.json\(\{ error: "Unauthorized" \}, \{ status: 401 \}\);\r?\n/g,
        "  const session = await requireApiSession();\n  const userId = session.user.id;\n",
      );
      n = n.replace(
        /  const \{ userId \} = await auth\(\);\r?\n  if \(!userId\) redirect\("\/sign-in"\);\r?\n/g,
        "  const session = await requireSession();\n  const userId = session.user.id;\n",
      );
      n = n.replace(/  const \{ userId \} = await auth\(\);\r?\n/g, "  const session = await requireSession();\n  const userId = session.user.id;\n");
      if (n !== t) {
        fs.writeFileSync(p, n);
        console.log("updated", p);
      }
    }
  }
}

walk(root);
