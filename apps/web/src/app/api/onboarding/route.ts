import { requireApiSession } from "@/lib/auth/session";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { userProfiles, userInterests, watchlists, watchlistItems } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { track } from "@/lib/posthog";
import { getOrCreateProfile } from "@/lib/entitlements";
import { getTopSignalIdsForInterests } from "@/lib/signals";
import { z } from "zod";
const schema = z.object({
  persona:        z.enum(["founder", "agency", "investor"]),
  interests:      z.array(z.string()),
  watchlistName:  z.string().optional(),
  newsletterFreq: z.enum(["daily", "weekly", "skip"]),
});

export async function POST(req: NextRequest) {
  const session = await requireApiSession();
  const userId = session.user.id;

  const body = schema.parse(await req.json());

  await getOrCreateProfile(userId);

  const [updated] = await db
    .update(userProfiles)
    .set({
      persona:             body.persona,
      newsletterFrequency: body.newsletterFreq,
      onboardingCompleted: true,
    })
    .where(eq(userProfiles.userId, userId))
    .returning({ userId: userProfiles.userId });

  if (!updated) {
    return NextResponse.json({ error: "Profile update failed" }, { status: 500 });
  }

  await db
    .delete(userInterests)
    .where(and(eq(userInterests.userId, userId), eq(userInterests.kind, "category")));

  if (body.interests.length > 0) {
    await db
      .insert(userInterests)
      .values(body.interests.map((v) => ({ userId, kind: "category", value: v })))
      .onConflictDoNothing();
  }

  if (body.watchlistName?.trim()) {
    const [created] = await db
      .insert(watchlists)
      .values({ userId, name: body.watchlistName.trim() })
      .returning();

    if (created) {
      const signalIds = await getTopSignalIdsForInterests(body.interests, 5);
      if (signalIds.length > 0) {
        await db
          .insert(watchlistItems)
          .values(signalIds.map((signalId) => ({ watchlistId: created.id, signalId })))
          .onConflictDoNothing();
      }
    }
  }
  track(userId, "onboarding.completed", {
    persona: body.persona,
    newsletterFreq: body.newsletterFreq,
    interestsCount: body.interests.length,
  });

  return NextResponse.json({ ok: true });
}
