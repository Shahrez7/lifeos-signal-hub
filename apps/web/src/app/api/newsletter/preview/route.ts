import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/session";
import { getLatestNewsletter } from "@/lib/content";
import { sendViaResend } from "@/lib/resend";
import { z } from "zod";

export async function POST(req: NextRequest) {
  const session = await requireApiSession();
  const email = session.user.email;
  if (!email) {
    return NextResponse.json({ error: "No email on account" }, { status: 400 });
  }

  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json(
      { error: "Email not configured. Set RESEND_API_KEY in .env.local." },
      { status: 503 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const { reportId } = z.object({ reportId: z.string().uuid().optional() }).parse(body);

  const { getPublishedReport } = await import("@/lib/content");
  const item = reportId
    ? await getPublishedReport(reportId)
    : await getLatestNewsletter();

  if (!item) {
    return NextResponse.json({ error: "No published newsletter found" }, { status: 404 });
  }

  const html = item.bodyHtml ?? (
    item.bodyMd
      ? `<pre style="font-family:system-ui,sans-serif;white-space:pre-wrap">${item.bodyMd.replace(/</g, "&lt;")}</pre>`
      : "<p>No content available for this edition.</p>"
  );

  const result = await sendViaResend({
    to: email,
    subject: `[Preview] ${item.title}`,
    html: `
      <div style="font-family:system-ui,sans-serif;max-width:640px;margin:0 auto">
        <p style="color:#666;font-size:12px">LifeOS newsletter preview — not a scheduled send.</p>
        <hr />
        ${html}
        <hr />
        <p style="color:#666;font-size:12px"><a href="${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3001"}/app/reports/${item.id}">View in app</a></p>
      </div>
    `,
  });

  return NextResponse.json({ sent: true, to: email, resendId: result?.id ?? null });
}
