import { requireApiSession } from "@/lib/auth/session";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { watchlists, watchlistItems } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

async function verifyOwner(watchlistId: string, userId: string) {
  const wl = await db.query.watchlists.findFirst({ where: eq(watchlists.id, watchlistId) });
  return wl?.userId === userId ? wl : null;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiSession();
  const userId = session.user.id;

  const { id: watchlistId } = await params;
  const wl = await verifyOwner(watchlistId, userId);
  if (!wl) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { signalId } = z.object({ signalId: z.string().uuid() }).parse(await req.json());

  await db
    .insert(watchlistItems)
    .values({ watchlistId, signalId })
    .onConflictDoNothing();

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiSession();
  const userId = session.user.id;

  const { id: watchlistId } = await params;
  const wl = await verifyOwner(watchlistId, userId);
  if (!wl) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { signalId } = z.object({ signalId: z.string().uuid() }).parse(await req.json());

  await db
    .delete(watchlistItems)
    .where(and(eq(watchlistItems.watchlistId, watchlistId), eq(watchlistItems.signalId, signalId)));

  return NextResponse.json({ ok: true });
}
