"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { clsx } from "clsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const FREQUENCIES = [
  { key: "daily", label: "Daily", desc: "Top signals every morning" },
  { key: "weekly", label: "Weekly", desc: "Full briefing every Monday" },
  { key: "skip", label: "Off", desc: "I'll check the feed manually" },
] as const;

export function NewsletterForm({
  initialFrequency,
  initialPersona,
}: {
  initialFrequency: string;
  initialPersona: string;
}) {
  const [frequency, setFrequency] = useState(initialFrequency);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newsletter: frequency }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function sendPreview() {
    setSending(true);
    setSendMsg(null);
    try {
      const res = await fetch("/api/newsletter/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSendMsg(data.error ?? "Send failed");
        return;
      }
      setSendMsg(`Preview sent to ${data.to}`);
    } catch {
      setSendMsg("Send failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Delivery frequency</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 grid gap-2">
          {FREQUENCIES.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFrequency(f.key)}
              className={clsx(
                "text-left px-4 py-3 rounded-[var(--radius-md)] border text-sm transition flex items-center justify-between",
                frequency === f.key
                  ? "border-[var(--color-accent)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                  : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]",
              )}
            >
              <div>
                <span className="font-medium">{f.label}</span>
                <span className="ml-2 text-[var(--color-muted-foreground)]">{f.desc}</span>
              </div>
              {frequency === f.key && <Check className="size-4 shrink-0" />}
            </button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Persona mode</CardTitle>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Your newsletter frames signals through your operator persona.
          </p>
        </CardHeader>
        <CardContent className="pt-0 text-sm">
          Current: <span className="font-medium capitalize text-[var(--color-foreground)]">{initialPersona}</span>
          <span className="text-[var(--color-muted-foreground)]">
            {" "}
            — change in{" "}
            <Link href="/app/settings/profile" className="text-[var(--color-accent)] hover:underline">
              Profile
            </Link>
          </span>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button type="button" onClick={save} disabled={saving} variant={saved ? "secondary" : "primary"}>
          {saved ? (
            <>
              <Check className="size-4" /> Saved
            </>
          ) : saving ? (
            "Saving…"
          ) : (
            "Save preferences"
          )}
        </Button>
        <Button type="button" variant="secondary" onClick={sendPreview} disabled={sending || frequency === "skip"}>
          {sending ? "Sending…" : "Send preview to my email"}
        </Button>
      </div>
      {sendMsg && (
        <p
          className={clsx(
            "text-sm",
            sendMsg.includes("sent") ? "text-[var(--color-success)]" : "text-[var(--color-destructive)]",
          )}
        >
          {sendMsg}
        </p>
      )}
    </div>
  );
}
