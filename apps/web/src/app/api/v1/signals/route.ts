import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getPaginatedSignals } from "@/lib/signals";
import { checkEntitlement, checkApiRateLimit, getUserPlan } from "@/lib/entitlements";
import { z } from "zod";

const schema = z.object({
  limit:    z.coerce.number().int().min(1).max(100).default(50),
  offset:   z.coerce.number().int().min(0).default(0),
  category: z.string().optional(),
  since:    z.string().optional(),
});

async function authenticateApiKey(req: NextRequest) {
  const apiKey = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!apiKey) return null;

  const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.apiKey, apiKey)).limit(1);
  return profile ?? null;
}

export async function GET(req: NextRequest) {
  const profile = await authenticateApiKey(req);
  if (!profile) return NextResponse.json({ error: "Authorization required" }, { status: 401 });

  const hasApi = await checkEntitlement(profile.userId, "hasApiAccess");
  if (!hasApi) return NextResponse.json({ error: "API access requires Pro plan" }, { status: 403 });

  const plan = await getUserPlan(profile.userId);
  const rate = await checkApiRateLimit(profile.userId, "/api/v1/signals", plan);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Daily API rate limit exceeded", limit: rate.limit },
      { status: 429, headers: { "X-RateLimit-Limit": String(rate.limit), "X-RateLimit-Remaining": "0" } },
    );
  }

  const params = schema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const result = await getPaginatedSignals({ ...params, hoursDelay: 0 });

  return NextResponse.json(result, {
    headers: {
      "X-Total-Count": String(result.total),
      "X-RateLimit-Limit": String(rate.limit),
      "X-RateLimit-Remaining": String(rate.remaining),
    },
  });
}
