"use client";

import { useState } from "react";
import { Check, X, Plus } from "lucide-react";
import { clsx } from "clsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const CATEGORIES = [
  "Infrastructure",
  "LLMs",
  "Agents",
  "OSS",
  "Enterprise",
  "Funding",
  "GTM",
  "Research",
];

export function InterestsForm({
  initialCategories,
  initialKeywords,
}: {
  initialCategories: string[];
  initialKeywords: string[];
}) {
  const [categories, setCategories] = useState<string[]>(initialCategories);
  const [keywords, setKeywords] = useState<string[]>(initialKeywords);
  const [kw, setKw] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function toggleCategory(cat: string) {
    setCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  }

  function addKeyword() {
    const trimmed = kw.trim();
    if (trimmed && !keywords.includes(trimmed)) {
      setKeywords((prev) => [...prev, trimmed]);
    }
    setKw("");
  }

  function removeKeyword(word: string) {
    setKeywords((prev) => prev.filter((k) => k !== word));
  }

  async function save() {
    setSaving(true);
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ interests: categories, keywords }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Signal categories</CardTitle>
          <p className="text-sm text-[var(--color-muted-foreground)]">Select areas to personalize your feed.</p>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = categories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={clsx(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md)] border text-sm transition",
                    active
                      ? "border-[var(--color-accent)] bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                      : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]",
                  )}
                >
                  {active && <Check className="size-3.5" />}
                  {cat}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Feed showing: {categories.length > 0 ? categories.join(", ") : "all categories"}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Keywords and companies</CardTitle>
          <p className="text-sm text-[var(--color-muted-foreground)]">Track specific companies, tools, or topics.</p>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          <div className="flex gap-2">
            <Input
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addKeyword();
              }}
              placeholder="e.g. Anthropic, MCP, RAG…"
              className="flex-1"
            />
            <Button type="button" variant="secondary" onClick={addKeyword} className="h-10 w-10 p-0 shrink-0">
              <Plus className="size-4" />
            </Button>
          </div>
          {keywords.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {keywords.map((k) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-muted)] text-sm"
                >
                  {k}
                  <button
                    type="button"
                    onClick={() => removeKeyword(k)}
                    className="text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Button type="button" onClick={save} disabled={saving} variant={saved ? "secondary" : "primary"}>
        {saved ? (
          <>
            <Check className="size-4" /> Saved
          </>
        ) : saving ? (
          "Saving…"
        ) : (
          "Save interests"
        )}
      </Button>
    </div>
  );
}
