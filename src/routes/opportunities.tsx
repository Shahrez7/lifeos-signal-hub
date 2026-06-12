import React, { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Lightbulb, Loader2, Play, ChevronDown, ChevronRight, Star } from "lucide-react";

export const Route = createFileRoute("/opportunities")({
  component: OpportunitiesPage,
});

type Opportunity = {
  id: string;
  title: string;
  technology: string;
  market_size_estimate: string;
  key_risks: string[];
  comparable_companies: string[];
  week_iso: string;
  score: number;
  status: string;
  created_at: string;
};

const WORKER = import.meta.env.VITE_SYNTHESIS_WORKER_URL ?? "http://localhost:8001";

function ScoreBadge({ score }: { score: number }) {
  const color = score >= 80 ? "text-primary border-primary" : score >= 60 ? "text-accent border-accent" : "text-muted-foreground border-border";
  return <span className={`text-xs font-mono border px-1.5 py-0.5 ${color}`}>{score}</span>;
}

export default function OpportunitiesPage() {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data: opps = [], isFetching } = useQuery<Opportunity[]>({
    queryKey: ["opportunities"],
    queryFn: async () => {
      const res = await fetch(`${WORKER}/opportunity-extract/list?limit=30`);
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    refetchInterval: 30000,
  });

  const extractMut = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${WORKER}/opportunity-extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 10 }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["opportunities"] }),
  });

  return (
    <div className="p-6 space-y-6 font-mono max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Lightbulb className="size-5 text-accent" />
          <h1 className="text-xl font-display tracking-tight">OPPORTUNITIES</h1>
          {isFetching && <Loader2 className="size-3 text-muted-foreground animate-spin" />}
        </div>
        <button
          onClick={() => extractMut.mutate()}
          disabled={extractMut.isPending}
          className="flex items-center gap-2 px-4 py-1.5 border border-accent text-accent hover:bg-accent/10 text-xs transition disabled:opacity-50"
        >
          {extractMut.isPending ? <Loader2 className="size-3 animate-spin" /> : <Play className="size-3" />}
          EXTRACT NOW
        </button>
      </div>

      {extractMut.isSuccess && (
        <div className="border border-primary/30 bg-primary/5 p-3 text-xs text-primary">
          New opportunity: <strong>{extractMut.data?.title}</strong> — score {extractMut.data?.score}
        </div>
      )}
      {extractMut.isError && (
        <div className="border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          {String(extractMut.error)}
        </div>
      )}

      {opps.length === 0 ? (
        <div className="border border-border p-8 text-center text-muted-foreground text-sm">
          No opportunities extracted yet. Click EXTRACT NOW to run the pipeline on recent signals.
        </div>
      ) : (
        <div className="space-y-2">
          {opps.map((opp) => {
            const isOpen = expanded === opp.id;
            return (
              <div key={opp.id} className="border border-border">
                <button
                  className="w-full flex items-center gap-3 px-4 py-3 text-xs text-left hover:bg-secondary/30 transition"
                  onClick={() => setExpanded(isOpen ? null : opp.id)}
                >
                  {isOpen ? <ChevronDown className="size-3 flex-shrink-0" /> : <ChevronRight className="size-3 flex-shrink-0" />}
                  <ScoreBadge score={opp.score} />
                  <span className="text-foreground font-medium flex-1 truncate">{opp.title}</span>
                  <span className="text-accent hidden sm:block truncate max-w-[160px]">{opp.technology}</span>
                  <span className="text-muted-foreground hidden md:block">{opp.week_iso}</span>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-1 space-y-4 border-t border-border bg-background/30 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <div className="text-muted-foreground tracking-widest text-[10px]">TECHNOLOGY</div>
                        <div className="text-foreground">{opp.technology || "—"}</div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-muted-foreground tracking-widest text-[10px]">MARKET SIZE</div>
                        <div className="text-foreground">{opp.market_size_estimate || "—"}</div>
                      </div>
                    </div>

                    {opp.comparable_companies?.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-muted-foreground tracking-widest text-[10px]">COMPARABLE COMPANIES</div>
                        <div className="flex flex-wrap gap-1">
                          {opp.comparable_companies.map((c, i) => (
                            <span key={i} className="border border-border px-2 py-0.5 text-foreground/70">{c}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {opp.key_risks?.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-muted-foreground tracking-widest text-[10px]">KEY RISKS</div>
                        <ul className="space-y-0.5">
                          {opp.key_risks.map((r, i) => (
                            <li key={i} className="text-muted-foreground">• {r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
