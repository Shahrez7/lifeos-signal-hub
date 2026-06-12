import { requireApiSession } from "@/lib/auth/session";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { checkEntitlement } from "@/lib/entitlements";
import { randomBytes } from "crypto";

export async function POST() {
  const session = await requireApiSession();
  const userId = session.user.id;

  const hasApiAccess = await checkEntitlement(userId, "hasApiAccess");
  if (!hasApiAccess) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const apiKey = `sk_live_${randomBytes(32).toString("hex")}`;

  await db
    .update(userProfiles)
    .set({ apiKey })
    .where(eq(userProfiles.userId, userId));

  return NextResponse.json({ apiKey });
}

export async function DELETE() {
  const session = await requireApiSession();
  const userId = session.user.id;

  await db
    .update(userProfiles)
    .set({ apiKey: null })
    .where(eq(userProfiles.userId, userId));

  return NextResponse.json({ ok: true });
}
