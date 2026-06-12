import { requireApiSession } from "@/lib/auth/session";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { savedSignals } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiSession();
  const userId = session.user.id;
  const { id: signalId } = await params;

  await db
    .insert(savedSignals)
    .values({ userId, signalId })
    .onConflictDoNothing();

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireApiSession();
  const userId = session.user.id;
  const { id: signalId } = await params;

  await db
    .delete(savedSignals)
    .where(and(eq(savedSignals.userId, userId), eq(savedSignals.signalId, signalId)));

  return NextResponse.json({ ok: true });
}
