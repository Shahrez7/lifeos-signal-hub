import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { buildCheckoutUrl, type CheckoutPlan } from "@/lib/lemonsqueezy";

const CHECKOUT_PLANS = new Set<CheckoutPlan>(["starter", "pro", "team"]);

export async function GET(req: NextRequest) {
  const plan = req.nextUrl.searchParams.get("plan");
  if (!plan || !CHECKOUT_PLANS.has(plan as CheckoutPlan)) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  const session = await requireSession();
  const url = buildCheckoutUrl(plan as CheckoutPlan, session.user.id, session.user.email);

  if (!url) {
    return NextResponse.json(
      { error: "Checkout not configured. Set LEMONSQUEEZY_STORE_SLUG and variant IDs in .env.local." },
      { status: 503 },
    );
  }

  return NextResponse.redirect(url);
}
