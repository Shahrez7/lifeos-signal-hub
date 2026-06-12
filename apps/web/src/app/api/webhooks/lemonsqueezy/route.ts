import { verifyLemonSqueezySignature, processLemonSqueezyWebhook, webhookHasMeta } from "@/lib/lemonsqueezy";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.LEMONSQUEEZY_WEBHOOK_SECRET) {
    return new Response("Lemon Squeezy webhook secret not configured", { status: 500 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("X-Signature");

  if (!verifyLemonSqueezySignature(rawBody, signature)) {
    return new Response("Invalid signature", { status: 400 });
  }

  let data: unknown;
  try {
    data = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  if (!webhookHasMeta(data)) {
    return new Response("Invalid payload", { status: 400 });
  }

  try {
    await processLemonSqueezyWebhook(data);
  } catch (err) {
    console.error("[lemonsqueezy] webhook handler error:", err);
    return new Response("Webhook processing failed", { status: 500 });
  }

  return new Response("OK", { status: 200 });
}
