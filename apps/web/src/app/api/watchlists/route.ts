import { requireApiSession } from "@/lib/auth/session";
import { getWatchlistQuota } from "@/lib/entitlements";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { watchlists } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";

export async function GET() {
  const session = await requireApiSession();
  const userId = session.user.id;

  const rows = await db.select().from(watchlists).where(eq(watchlists.userId, userId));
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const session = await requireApiSession();
  const userId = session.user.id;

  const quota = await getWatchlistQuota(userId);
  if (!quota.allowed) {
    return NextResponse.json(
      { error: "Watchlist limit reached", current: quota.current, max: quota.max },
      { status: 403 },
    );
  }

  const { name } = z.object({ name: z.string().min(1).max(80) }).parse(await req.json());
  const [created] = await db.insert(watchlists).values({ userId, name }).returning();
  return NextResponse.json(created);
}
