import React, { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Network, Loader2, Search, RefreshCw, Play } from "lucide-react";

export const Route = createFileRoute("/ecosystem")({
  component: EcosystemPage,
});

type EcosystemStats = { nodes: number; edges: number; by_kind: Record<string, number> };
type Neighbor = { id: string; name: string; kind: string; depth: number };
type Edge = { from: string; relation: string; to: string };

const WORKER = import.meta.env.VITE_SYNTHESIS_WORKER_URL ?? "http://localhost:8001";

const KIND_COLOR: Record<string, string> = {
  Organization: "text-primary border-primary/40",
  Model:        "text-accent border-accent/40",
  Framework:    "text-yellow-400 border-yellow-400/40",
  Benchmark:    "text-purple-400 border-purple-400/40",
  Paper:        "text-muted-foreground border-border",
};

export default function EcosystemPage() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [activeEntity, setActiveEntity] = useState<string | null>(null);

  const { data: stats } = useQuery<EcosystemStats>({
    queryKey: ["ecosystem-stats"],
    queryFn: async () => {
      const res = await fetch(`${WORKER}/ecosystem/stats`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const { data: graph, isFetching: graphFetching } = useQuery<{ nodes: Neighbor[]; edges: Edge[] }>({
    queryKey: ["ecosystem-neighbors", activeEntity],
    queryFn: async () => {
      if (!activeEntity) return { nodes: [], edges: [] };
      const res = await fetch(`${WORKER}/ecosystem/neighbors/${encodeURIComponent(activeEntity)}?depth=2`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: !!activeEntity,
  });

  const updateMut = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${WORKER}/ecosystem/update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 20 }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ecosystem-stats"] });
    },
  });

  return (
    <div className="p-6 space-y-6 font-mono max-w-6xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Network className="size-5 text-primary" />
          <h1 className="text-xl font-display tracking-tight">ECOSYSTEM_GRAPH</h1>
        </div>
        <button
          onClick={() => updateMut.mutate()}
          disabled={updateMut.isPending}
          className="flex items-center gap-2 px-4 py-1.5 border border-border hover:border-primary hover:text-primary text-muted-foreground text-xs transition disabled:opacity-50"
        >
          {updateMut.isPending ? <Loader2 className="size-3 animate-spin" /> : <Play className="size-3" />}
          EXTRACT ENTITIES
        </button>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="border border-border p-3 space-y-1">
            <div className="text-muted-foreground">NODES</div>
            <div className="text-2xl font-display text-primary">{stats.nodes}</div>
          </div>
          <div className="border border-border p-3 space-y-1">
            <div className="text-muted-foreground">EDGES</div>
            <div className="text-2xl font-display text-accent">{stats.edges}</div>
          </div>
          {Object.entries(stats.by_kind ?? {}).slice(0, 2).map(([kind, count]) => (
            <div key={kind} className="border border-border p-3 space-y-1">
              <div className="text-muted-foreground">{kind.toUpperCase()}</div>
              <div className="text-2xl font-display text-foreground">{count}</div>
            </div>
          ))}
        </div>
      )}

      {/* Entity search */}
      <div className="flex gap-2">
        <div className="flex-1 flex items-center gap-2 border border-border px-3 py-2">
          <Search className="size-3 text-muted-foreground flex-shrink-0" />
          <input
            className="bg-transparent flex-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
            placeholder="Search entity (e.g. Anthropic, LangChain, GPT-4)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && query.trim() && setActiveEntity(query.trim())}
          />
        </div>
        <button
          onClick={() => query.trim() && setActiveEntity(query.trim())}
          className="px-4 py-2 border border-primary text-primary hover:bg-primary/10 text-xs transition"
        >
          EXPLORE
        </button>
      </div>

      {/* Graph view */}
      {activeEntity && (
        <div className="border border-border">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between text-xs">
            <span className="text-primary font-medium">{activeEntity}</span>
            {graphFetching && <Loader2 className="size-3 animate-spin text-muted-foreground" />}
            {graph && <span className="text-muted-foreground">{graph.nodes.length} nodes · {graph.edges.length} edges</span>}
          </div>

          {graph && graph.nodes.length > 0 ? (
            <div className="p-4 space-y-4">
              {/* Node list grouped by depth */}
              {[0, 1, 2].map((depth) => {
                const nodes = graph.nodes.filter((n) => n.depth === depth);
                if (!nodes.length) return null;
                return (
                  <div key={depth} className="space-y-2">
                    <div className="text-[10px] text-muted-foreground tracking-widest">
                      {depth === 0 ? "ROOT" : `DEPTH ${depth}`}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {nodes.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => { setQuery(n.name); setActiveEntity(n.name); }}
                          className={`text-xs border px-2 py-1 hover:opacity-80 transition ${KIND_COLOR[n.kind] ?? "text-foreground border-border"}`}
                        >
                          {n.name}
                          <span className="ml-1 text-[10px] opacity-60">{n.kind}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

              {/* Edge list */}
              {graph.edges.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] text-muted-foreground tracking-widest">RELATIONSHIPS</div>
                  <div className="space-y-0.5 max-h-48 overflow-y-auto">
                    {graph.edges.map((e, i) => {
                      const from = graph.nodes.find((n) => n.id === e.from);
                      const to   = graph.nodes.find((n) => n.id === e.to);
                      return (
                        <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="text-foreground/70">{from?.name ?? "?"}</span>
                          <span className="text-primary/60">→ {e.relation} →</span>
                          <span className="text-foreground/70">{to?.name ?? "?"}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : graph && graph.nodes.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground text-xs">
              Entity not found. Try running EXTRACT ENTITIES first, or check the spelling.
            </div>
          ) : null}
        </div>
      )}

      {updateMut.isSuccess && (
        <div className="text-xs text-primary border border-primary/30 bg-primary/5 p-3">
          Extracted: {updateMut.data?.nodes_upserted} nodes, {updateMut.data?.edges_upserted} edges from {updateMut.data?.signals_processed} signals.
        </div>
      )}
    </div>
  );
}
