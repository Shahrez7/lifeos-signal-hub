"use client";

import { useState } from "react";
import Link from "next/link";
import { Trash2, Share2, Check, X } from "lucide-react";
import { clsx } from "clsx";
import type { SignalRow } from "@/lib/signals";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";

export function WatchlistDetail({
  watchlistId,
  initialSignals,
  shareToken,
  isShared,
}: {
  watchlistId: string;
  initialSignals: SignalRow[];
  shareToken: string | null;
  isShared: boolean;
}) {
  const [signals, setSignals] = useState(initialSignals);
  const [shared, setShared] = useState(isShared);
  const [token, setToken] = useState(shareToken);
  const [copied, setCopied] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  async function removeSignal(signalId: string) {
    setRemovingId(signalId);
    await fetch(`/api/watchlists/${watchlistId}/signals`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signalId }),
    });
    setSignals((prev) => prev.filter((s) => s.id !== signalId));
    setRemovingId(null);
  }

  async function enableSharing() {
    const res = await fetch(`/api/watchlists/${watchlistId}/share`, { method: "POST" });
    const data = await res.json();
    setToken(data.shareToken);
    setShared(true);
  }

  function copyShareLink() {
    if (!token) return;
    navigator.clipboard.writeText(`${window.location.origin}/watchlists/shared/${token}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="pt-5 flex flex-wrap items-center gap-3">
          {shared && token ? (
            <>
              <span className="text-xs text-[var(--color-muted-foreground)] flex-1 truncate font-mono">
                /watchlists/shared/{token}
              </span>
              <Button type="button" variant={copied ? "secondary" : "ghost"} className="h-9 px-3 text-xs" onClick={copyShareLink}>
                {copied ? (
                  <>
                    <Check className="size-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Share2 className="size-3.5" /> Copy link
                  </>
                )}
              </Button>
            </>
          ) : (
            <Button type="button" variant="secondary" className="h-9 px-3 text-xs" onClick={enableSharing}>
              <Share2 className="size-3.5" />
              Share this watchlist
            </Button>
          )}
          <Link href="/app/feed" className="text-sm font-medium text-[var(--color-accent)] hover:underline ml-auto">
            Add signals from feed
          </Link>
        </CardContent>
      </Card>

      {signals.length === 0 ? (
        <EmptyState
          title="No signals yet"
          description="Browse the feed and add signals to this watchlist."
          action={<LinkButton href="/app/feed">Browse feed</LinkButton>}
        />
      ) : (
        <div className="grid gap-3">
          {signals.map((s) => (
            <Card key={s.id} className="transition hover:border-[var(--color-border-strong)]">
              <CardContent className="pt-4 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <StatusBadge variant="info">{s.category}</StatusBadge>
                    <span className="text-xs text-[var(--color-muted-foreground)]">{s.date}</span>
                  </div>
                  <Link
                    href={`/app/signals/${s.id}`}
                    className="text-sm font-semibold text-[var(--color-foreground)] hover:text-[var(--color-accent)] transition line-clamp-1"
                  >
                    {s.title}
                  </Link>
                  <div className="text-xs text-[var(--color-muted-foreground)] mt-0.5">{s.source}</div>
                </div>
                <button
                  type="button"
                  onClick={() => removeSignal(s.id)}
                  disabled={removingId === s.id}
                  className={clsx(
                    "shrink-0 p-2 rounded-[var(--radius-md)] text-[var(--color-muted-foreground)] hover:bg-red-50 hover:text-[var(--color-destructive)] transition disabled:opacity-40",
                  )}
                  title="Remove from watchlist"
                >
                  {removingId === s.id ? <X className="size-4" /> : <Trash2 className="size-4" />}
                </button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
