"use client";

import { useState } from "react";
import { ListPlus, Check, ChevronDown } from "lucide-react";
import { SaveButton } from "@/components/SaveButton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type WatchlistOption = { id: string; name: string };

export function SignalDetailActions({
  signalId,
  initialSaved,
  watchlists,
}: {
  signalId: string;
  initialSaved: boolean;
  watchlists: WatchlistOption[];
}) {
  const [open, setOpen] = useState(false);
  const [addedTo, setAddedTo] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<string | null>(null);

  async function addToWatchlist(watchlistId: string) {
    if (pending || addedTo.has(watchlistId)) return;
    setPending(watchlistId);
    try {
      const res = await fetch(`/api/watchlists/${watchlistId}/signals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signalId }),
      });
      if (res.ok) setAddedTo((prev) => new Set(prev).add(watchlistId));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SaveButton signalId={signalId} initialSaved={initialSaved} />

      {watchlists.length > 0 ? (
        <div className="relative">
          <Button type="button" variant="ghost" className="h-9 px-3 text-xs" onClick={() => setOpen((v) => !v)}>
            <ListPlus className="size-3.5" />
            Add to watchlist
            <ChevronDown className={cn("size-3.5 transition", open && "rotate-180")} />
          </Button>
          {open && (
            <div className="absolute left-0 top-full z-20 mt-1 min-w-[220px] rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-md)] py-1">
              {watchlists.map((wl) => {
                const done = addedTo.has(wl.id);
                return (
                  <button
                    key={wl.id}
                    type="button"
                    disabled={pending === wl.id || done}
                    onClick={() => addToWatchlist(wl.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-left hover:bg-[var(--color-muted)] transition disabled:opacity-60"
                  >
                    <span className="truncate">{wl.name}</span>
                    {done && <Check className="size-3.5 text-[var(--color-accent)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <span className="text-xs text-[var(--color-muted-foreground)]">Create a watchlist to track this signal</span>
      )}
    </div>
  );
}
