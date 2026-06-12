from pathlib import Path

ROOT = Path("e:/LifeOS/apps/web/src")

API_OLD = """  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
"""
API_NEW = """  const session = await requireApiSession();
  const userId = session.user.id;
"""

for path in list(ROOT.rglob("*.ts")) + list(ROOT.rglob("*.tsx")):
    if ".next" in str(path):
        continue
    t = path.read_text(encoding="utf-8")
    if "@clerk" not in t:
        continue
    orig = t
    is_api = "/api/" in path.as_posix()
    if 'import { auth } from "@clerk/nextjs/server";' in t:
        if is_api:
            t = t.replace(
                'import { auth } from "@clerk/nextjs/server";',
                'import { requireApiSession } from "@/lib/auth/session";',
            )
        else:
            t = t.replace(
                'import { auth } from "@clerk/nextjs/server";',
                'import { requireSession } from "@/lib/auth/session";',
            )
    if API_OLD in t:
        t = t.replace(API_OLD, API_NEW)
    t = t.replace("  const { userId } = await auth();\n", "  const session = await requireSession();\n  const userId = session.user.id;\n")
    if t != orig:
        path.write_text(t, encoding="utf-8")
        print("updated", path)
