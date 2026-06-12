import { requireApiSession } from "@/lib/auth/session";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { watchlists } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { randomBytes } from "crypto";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiSession();
  const userId = session.user.id;

  const { id: watchlistId } = await params;
  const wl = await db.query.watchlists.findFirst({ where: eq(watchlists.id, watchlistId) });

  if (!wl || wl.userId !== userId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const shareToken = wl.shareToken ?? randomBytes(16).toString("hex");

  const [updated] = await db
    .update(watchlists)
    .set({ isShared: true, shareToken })
    .where(eq(watchlists.id, watchlistId))
    .returning({ shareToken: watchlists.shareToken });

  return NextResponse.json({ shareToken: updated.shareToken });
}
