import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { clusters, userProfiles } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";
import { checkEntitlement, checkApiRateLimit, getUserPlan } from "@/lib/entitlements";

export async function GET(req: NextRequest) {
  const apiKey = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!apiKey) return NextResponse.json({ error: "Authorization required" }, { status: 401 });

  const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.apiKey, apiKey)).limit(1);
  if (!profile) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });

  const hasApi = await checkEntitlement(profile.userId, "hasApiAccess");
  if (!hasApi) return NextResponse.json({ error: "API access requires Pro plan" }, { status: 403 });

  const plan = await getUserPlan(profile.userId);
  const rate = await checkApiRateLimit(profile.userId, "/api/v1/trends", plan);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Daily API rate limit exceeded", limit: rate.limit },
      { status: 429 },
    );
  }

  const rows = await db.select().from(clusters).orderBy(desc(clusters.velocityPct)).limit(50);
  return NextResponse.json(rows, {
    headers: {
      "X-RateLimit-Limit": String(rate.limit),
      "X-RateLimit-Remaining": String(rate.remaining),
    },
  });
}
