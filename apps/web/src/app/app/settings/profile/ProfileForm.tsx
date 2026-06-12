"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { clsx } from "clsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const PERSONAS = [
  { key: "founder",    label: "Founder",    desc: "Building products or companies in or around AI" },
  { key: "investor",   label: "Investor",   desc: "Evaluating deals, tracking market movements" },
  { key: "agency",     label: "Agency",     desc: "Selling AI services or strategy to clients" },
  { key: "enterprise", label: "Enterprise", desc: "Deploying or evaluating AI inside an organization" },
  { key: "developer",  label: "Developer",  desc: "Building with AI APIs and open-source tools" },
  { key: "researcher", label: "Researcher", desc: "Studying AI trends, capabilities, or implications" },
] as const;

export function ProfileForm({ initialPersona }: { initialPersona: string }) {
  const [persona, setPersona] = useState(initialPersona);
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);

  async function save() {
    setSaving(true);
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ persona }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Operator persona</CardTitle>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          Controls how operator actions are framed across the product.
        </p>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PERSONAS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPersona(p.key)}
              className={clsx(
                "text-left px-3 py-3 rounded-[var(--radius-md)] border text-sm transition duration-150",
                persona === p.key
                  ? "border-[var(--color-accent)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                  : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]",
              )}
            >
              <div className="font-semibold mb-0.5">{p.label}</div>
              <div className="text-xs opacity-80">{p.desc}</div>
            </button>
          ))}
        </div>
        <Button type="button" onClick={save} disabled={saving} variant={saved ? "secondary" : "primary"}>
          {saved ? (
            <>
              <Check className="size-4" /> Saved
            </>
          ) : saving ? (
            "Saving…"
          ) : (
            "Save profile"
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
