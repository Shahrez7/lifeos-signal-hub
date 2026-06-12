"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { clsx } from "clsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const CATEGORIES = ["Infrastructure", "Agents", "OSS", "Enterprise", "LLMs"];
const PERSONAS = ["founder", "agency", "investor"] as const;

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md)] border text-sm transition duration-150 capitalize",
        active
          ? "border-[var(--color-accent)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
          : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]",
      )}
    >
      {children}
    </button>
  );
}

export function SettingsForm({
  initialPersona,
  initialNewsletter,
  initialInterests,
}: {
  initialPersona: string;
  initialNewsletter: string;
  initialInterests: string[];
  userId: string;
}) {
  const [persona, setPersona] = useState(initialPersona);
  const [newsletter, setNewsletter] = useState(initialNewsletter);
  const [interests, setInterests] = useState<string[]>(initialInterests);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function toggleInterest(cat: string) {
    setInterests((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  }

  async function handleSave() {
    setSaving(true);
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ persona, newsletter, interests }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Operator persona</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-wrap gap-2">
            {PERSONAS.map((p) => (
              <Chip key={p} active={persona === p} onClick={() => setPersona(p)}>
                {p}
              </Chip>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Signal interests</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = interests.includes(cat);
              return (
                <Chip key={cat} active={active} onClick={() => toggleInterest(cat)}>
                  {active && <Check className="size-3.5" />}
                  {cat}
                </Chip>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Newsletter frequency</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-wrap gap-2">
            {[
              { key: "daily", label: "Daily brief" },
              { key: "weekly", label: "Weekly digest" },
              { key: "skip", label: "None" },
            ].map(({ key, label }) => (
              <Chip key={key} active={newsletter === key} onClick={() => setNewsletter(key)}>
                {label}
              </Chip>
            ))}
          </div>
        </CardContent>
      </Card>

      <Button type="button" onClick={handleSave} disabled={saving} variant={saved ? "secondary" : "primary"}>
        {saved ? (
          <>
            <Check className="size-4" /> Saved
          </>
        ) : saving ? (
          "Saving…"
        ) : (
          "Save changes"
        )}
      </Button>
    </div>
  );
}
