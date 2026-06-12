import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { user } from "@/lib/db/schema";
import { db } from "@/lib/db/client";
import { REFERRER_COOKIE } from "@/lib/referrals";
import { eq } from "drizzle-orm";
const MAX_AGE = 60 * 60 * 24 * 30;

export async function POST(req: NextRequest) {
  const { referrerId } = z.object({ referrerId: z.string().min(1) }).parse(await req.json());

  const [exists] = await db.select({ id: user.id }).from(user).where(eq(user.id, referrerId)).limit(1);
  if (!exists) {
    return NextResponse.json({ error: "Invalid referrer" }, { status: 400 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(REFERRER_COOKIE, referrerId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  return res;
}
