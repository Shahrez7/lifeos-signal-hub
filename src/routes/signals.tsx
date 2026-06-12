import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Panel } from "@/components/ui/panel";
import { ScoreBadge } from "@/components/ui/score-badge";
import { getSignalsFeed, getSignalsByIds } from "@/lib/dashboard.functions";
import { getWeeklySelectionIds, addToWeeklySet, removeFromWeeklySet } from "@/lib/selection.functions";
import { searchSignals } from "@/lib/search.functions";
import { Search, Plus, Minus, Star, Loader2 } from "lucide-react";

export const Route = createFileRoute("/signals")({
  head: () => ({ meta: [{ title: "Signals — LifeOS Archive" }] }),
  component: SignalsPage,
});

const BATCH      = 50;
const categories = ["All", "Infrastructure", "Agents", "OSS", "Enterprise", "LLMs", "Uncategorized"];

function SignalsPage() {
  const fetchFeed     = useServerFn(getSignalsFeed);
  const fetchByIds    = useServerFn(getSignalsByIds);
  const fetchSelIds   = useServerFn(getWeeklySelectionIds);
  const addToSet      = useServerFn(addToWeeklySet);
  const removeFromSet = useServerFn(removeFromWeeklySet);
  const search        = useServerFn(searchSignals);
  const qc            = useQueryClient();

  const [cat, setCat]               = useState<string>("All");
  const [q, setQ]                   = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");

  // ── Browse: infinite-scroll feed, server-side category filter ────────────
  const {
    data: feedData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: feedLoading,
  } = useInfiniteQuery({
    queryKey: ["signals-feed", cat],
    queryFn: ({ pageParam }: { pageParam: number }) =>
      fetchFeed({ data: { offset: pageParam, limit: BATCH, category: cat } }),
    initialPageParam: 0,
    getNextPageParam: (lastPage: any, allPages: any[]) => {
      const loaded = allPages.reduce((s: number, p: any) => s + p.signals.length, 0);
      return loaded < lastPage.total ? loaded : undefined;
    },
    enabled: debouncedQ.length <= 1,
  });

  const feedItems: any[] = feedData?.pages.flatMap((p: any) => p.signals) ?? [];
  const feedTotal: number = (feedData?.pages[0] as any)?.total ?? 0;

  // ── Search: Meilisearch/Qdrant IDs → hydrate full signal rows ───────────
  const { data: searchResult } = useQuery({
    queryKey: ["signal-search", debouncedQ, cat],
    queryFn:  () => search({ data: { query: debouncedQ, category: cat, limit: 100 } }),
    enabled:  debouncedQ.length > 1,
    staleTime: 10_000,
  });

  const { data: searchRows = [] } = useQuery({
    queryKey: ["signals-by-ids", searchResult?.ids],
    queryFn:  () => fetchByIds({ data: { ids: searchResult!.ids } }),
    enabled:  !!searchResult?.ids?.length,
    staleTime: 10_000,
  });

  // ── Weekly set ───────────────────────────────────────────────────────────
  const { data: selectionEntries = [] } = useQuery({
    queryKey: ["weekly-selection-ids"],
    queryFn:  () => fetchSelIds({ data: {} }),
    staleTime: 30_000,
  });

  const selectionSet = useMemo(
    () => new Set((selectionEntries as any[]).map((e) => e.id as string)),
    [selectionEntries],
  );

  const isSearching = debouncedQ.length > 1;
  const displayItems: any[] = isSearching ? (searchRows as any[]) : feedItems;
  const displayTotal = isSearching ? displayItems.length : feedTotal;

  function handleQueryChange(val: string) {
    setQ(val);
    const t = setTimeout(() => setDebouncedQ(val), 300);
    return () => clearTimeout(t);
  }

  function changeCategory(newCat: string) {
    setCat(newCat);
    setQ("");
    setDebouncedQ("");
  }

  const toggleMut = useMutation({
    mutationFn: async ({ id, inSet }: { id: string; inSet: boolean }) => {
      if (inSet) return removeFromSet({ data: { signalId: id } });
      return addToSet({ data: { signalId: id } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["weekly-selection-ids"] }),
  });

  const isLoading = feedLoading && !isSearching;

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <div className="font-mono text-xs text-primary text-glow-cyan tracking-widest">// SIGNAL_FEED</div>
        <h1 className="font-display text-4xl mt-1">Ingested signals</h1>
        <p className="font-mono text-sm text-muted-foreground mt-1">
          &gt; {displayItems.length} of {displayTotal.toLocaleString()} signals
          {selectionSet.size > 0 && (
            <span className="text-accent ml-2">· {selectionSet.size} in weekly set</span>
          )}
          {isSearching && searchResult?.source === "qdrant" && (
            <span className="text-accent ml-2">· semantic search</span>
          )}
          {isSearching && searchResult?.source === "meilisearch" && (
            <span className="text-accent ml-2">· full-text search</span>
          )}
        </p>
      </div>

      <Panel>
        <div className="p-3 flex flex-col md:flex-row gap-3 border-b border-border">
          <div className="relative flex-1">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="grep signals..."
              className="w-full bg-background border border-border pl-9 pr-3 py-2 font-mono text-sm focus:outline-none focus:border-primary focus:glow-cyan transition"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {categories.map((c) => (
              <button key={c} onClick={() => changeCategory(c)}
                className={`px-3 py-2 font-mono text-xs border transition ${
                  cat === c
                    ? "border-primary text-primary text-glow-cyan bg-primary/10"
                    : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
                }`}
              >{c.toUpperCase()}</button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-border">
          {isLoading && (
            <div className="p-8 flex items-center gap-3 font-mono text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> [SYS] loading signals…
            </div>
          )}
          {!isLoading && displayItems.length === 0 && (
            <div className="p-8 font-mono text-sm text-muted-foreground">
              <div className="text-primary">$ grep "{q}" --category={cat}</div>
              <div className="mt-2">&gt; No signals found. Run ingestion pipeline from Command Center.</div>
              <div className="cursor-blink" />
            </div>
          )}
          {displayItems.map((s: any) => {
            const inSet = selectionSet.has(s.id);
            return (
              <div key={s.id} className="flex items-start gap-3 p-4 hover:bg-secondary/30 transition group">
                <a href={s.url || "#"} target="_blank" rel="noreferrer" className="flex-1 flex items-start gap-4 min-w-0">
                  <div className="font-mono text-[10px] text-muted-foreground space-y-1 w-24 shrink-0">
                    <div className="text-primary">{s.id.slice(0, 8)}</div>
                    <div>{s.date}</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[10px] flex-wrap">
                      <span className="px-1.5 py-0.5 border border-border text-muted-foreground">{s.source}</span>
                      <span className="px-1.5 py-0.5 border border-primary/40 text-primary">{s.category}</span>
                      {inSet && (
                        <span className="flex items-center gap-1 px-1.5 py-0.5 border border-accent/40 text-accent bg-accent/5">
                          <Star className="size-2.5" /> WEEKLY SET
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base text-foreground group-hover:text-primary transition">{s.title}</h3>
                    {s.summary && <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{s.summary}</p>}
                  </div>
                  <ScoreBadge score={s.score} />
                </a>
                <button
                  onClick={() => toggleMut.mutate({ id: s.id, inSet })}
                  disabled={toggleMut.isPending}
                  title={inSet ? "Remove from weekly set" : "Add to weekly set"}
                  className={`shrink-0 flex items-center gap-1 px-2 py-1.5 border font-mono text-[10px] transition disabled:opacity-40 ${
                    inSet
                      ? "border-accent/40 text-accent hover:bg-destructive/10 hover:border-destructive hover:text-destructive"
                      : "border-border text-muted-foreground hover:border-accent hover:text-accent"
                  }`}
                >
                  {inSet ? <Minus className="size-3" /> : <Plus className="size-3" />}
                </button>
              </div>
            );
          })}
        </div>

        {/* Load More — only in browse mode */}
        {!isSearching && (hasNextPage || isFetchingNextPage) && (
          <div className="p-4 flex items-center justify-center border-t border-border">
            <button
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="flex items-center gap-2 px-6 py-2 border border-border font-mono text-xs text-muted-foreground hover:border-primary hover:text-primary transition disabled:opacity-50"
            >
              {isFetchingNextPage
                ? <><Loader2 className="size-3 animate-spin" /> LOADING…</>
                : `LOAD MORE · ${feedTotal - feedItems.length} remaining`}
            </button>
          </div>
        )}
        {!isSearching && !hasNextPage && feedItems.length > 0 && (
          <div className="p-3 text-center font-mono text-[10px] text-muted-foreground border-t border-border">
            ALL {feedTotal.toLocaleString()} SIGNALS LOADED
          </div>
        )}
      </Panel>
    </div>
  );
}
