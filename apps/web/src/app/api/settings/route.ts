import { requireApiSession } from "@/lib/auth/session";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { userProfiles, userInterests } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getOrCreateProfile } from "@/lib/entitlements";
import { z } from "zod";

const schema = z.object({
  persona:    z.enum(["founder", "agency", "investor", "enterprise", "developer", "researcher"]).optional(),
  newsletter: z.enum(["daily", "weekly", "skip"]).optional(),
  interests:  z.array(z.string()).optional(),
  keywords:   z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  const session = await requireApiSession();
  const userId = session.user.id;

  const body = schema.parse(await req.json());

  await getOrCreateProfile(userId);

  const updates: Record<string, string> = {};
  if (body.persona)    updates.persona             = body.persona;
  if (body.newsletter) updates.newsletterFrequency = body.newsletter;
  if (Object.keys(updates).length > 0) {
    await db.update(userProfiles).set(updates).where(eq(userProfiles.userId, userId));
  }

  if (body.interests !== undefined || body.keywords !== undefined) {
    await db.delete(userInterests).where(eq(userInterests.userId, userId));
    const items: { userId: string; kind: string; value: string }[] = [];
    (body.interests ?? []).forEach((v) => items.push({ userId, kind: "category", value: v }));
    (body.keywords  ?? []).forEach((v) => items.push({ userId, kind: "keyword",  value: v }));
    if (items.length > 0) {
      await db.insert(userInterests).values(items).onConflictDoNothing();
    }
  }

  return NextResponse.json({ ok: true });
}
