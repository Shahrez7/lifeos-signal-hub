import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireApiSession } from "@/lib/auth/session";
import { recordReferral } from "@/lib/referrals";
import { REFERRER_COOKIE } from "@/lib/referrals";

export async function POST() {
  const session = await requireApiSession();
  const jar = await cookies();
  const referrerId = jar.get(REFERRER_COOKIE)?.value;

  if (!referrerId) {
    return NextResponse.json({ linked: false });
  }

  const linked = await recordReferral(referrerId, session.user.id);
  if (linked) {
    jar.delete(REFERRER_COOKIE);
  }

  return NextResponse.json({ linked });
}
