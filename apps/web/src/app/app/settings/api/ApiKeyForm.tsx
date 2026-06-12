"use client";

import { useState } from "react";
import { Eye, EyeOff, RefreshCw, Copy, Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";

export function ApiKeyForm({ existingKey }: { existingKey: string | null }) {
  const [apiKey, setApiKey] = useState(existingKey);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [regen, setRegen] = useState(false);

  function mask(_key: string) {
    return `sk_live_${"•".repeat(32)}`;
  }

  function copyKey() {
    if (!apiKey) return;
    navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function regenerate() {
    if (!confirm("This will invalidate your existing API key. Continue?")) return;
    setRegen(true);
    const res = await fetch("/api/settings/api-key", { method: "POST" });
    const data = await res.json();
    setApiKey(data.apiKey);
    setRevealed(true);
    setRegen(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>API key</CardTitle>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          Use with the Signals API. Keep this secret.
        </p>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        {apiKey ? (
          <>
            <div className="flex items-center gap-2">
              <Input readOnly value={revealed ? apiKey : mask(apiKey)} className="font-mono text-xs" />
              <Button type="button" variant="secondary" className="h-10 w-10 p-0 shrink-0" onClick={() => setRevealed((v) => !v)}>
                {revealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </Button>
              <Button
                type="button"
                variant={copied ? "secondary" : "ghost"}
                className="h-10 w-10 p-0 shrink-0"
                onClick={copyKey}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </Button>
            </div>
            <Button type="button" variant="ghost" className="h-9 px-0 text-xs text-[var(--color-destructive)]" onClick={regenerate} disabled={regen}>
              <RefreshCw className={cn("size-3.5", regen && "animate-spin")} />
              Regenerate key
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[var(--color-muted-foreground)]">No API key generated yet.</p>
            <Button type="button" onClick={regenerate} disabled={regen}>
              <RefreshCw className={cn("size-4", regen && "animate-spin")} />
              Generate API key
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
