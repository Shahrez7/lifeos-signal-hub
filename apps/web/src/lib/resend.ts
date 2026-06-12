type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

export async function sendViaResend({ to, subject, html }: SendEmailInput): Promise<{ id: string } | null> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL ?? "LifeOS <onboarding@resend.dev>";

  if (!apiKey) {
    throw new Error("RESEND_API_KEY not configured");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Resend error: ${err}`);
  }

  const data = await res.json() as { id?: string };
  return data.id ? { id: data.id } : null;
}
