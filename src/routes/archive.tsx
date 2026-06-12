import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Panel } from "@/components/ui/panel";
import { ScoreBadge } from "@/components/ui/score-badge";
import { getArchive } from "@/lib/dashboard.functions";
import { exportArchiveCsv } from "@/lib/content.functions";
import { Search, Download, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

export const Route = createFileRoute("/archive")({
  head: () => ({ meta: [{ title: "Archive — LifeOS Archive" }] }),
  component: ArchivePage,
});

const PAGE_SIZE = 50;

function ArchivePage() {
  const fetchArchive = useServerFn(getArchive);
  const exportCsv    = useServerFn(exportArchiveCsv);

  const [q, setQ]       = useState("");
  const [liveQ, setLiveQ] = useState("");
  const [page, setPage] = useState(0);

  // Debounce search to avoid firing on every keystroke
  function handleSearch(val: string) {
    setLiveQ(val);
    const t = setTimeout(() => { setQ(val); setPage(0); }, 400);
    return () => clearTimeout(t);
  }

  const { data, isLoading } = useQuery({
    queryKey: ["archive", page, q],
    queryFn: () => fetchArchive({ data: { offset: page * PAGE_SIZE, limit: PAGE_SIZE, q } }),
    placeholderData: (prev: any) => prev,
  });

  const rows       = (data as any)?.rows  ?? [];
  const total      = (data as any)?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="font-mono text-xs text-primary text-glow-cyan tracking-widest">// HISTORICAL_ARCHIVE</div>
          <h1 className="font-display text-4xl mt-1">Signal archive</h1>
          <p className="font-mono text-sm text-muted-foreground mt-1">
            &gt; {total.toLocaleString()} records · cold storage indexed since 2024-Q1
            {q && <span className="text-accent ml-2">· filtered by "{q}"</span>}
          </p>
        </div>
        <button
          onClick={async () => {
            const { csv } = await exportCsv({ data: undefined });
            const blob = new Blob([csv], { type: "text/csv" });
            const url  = URL.createObjectURL(blob);
            const a    = document.createElement("a");
            a.href     = url;
            a.download = `signals-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="flex items-center gap-2 px-4 py-2 border border-primary text-primary hover:bg-primary hover:text-primary-foreground transition font-mono text-xs glow-cyan"
        >
          <Download className="size-4" /> EXPORT.csv ({total.toLocaleString()})
        </button>
      </div>

      <Panel>
        <div className="p-3 border-b border-border">
          <div className="relative">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={liveQ}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="search archive..."
              className="w-full bg-background border border-border pl-9 pr-3 py-2 font-mono text-sm focus:outline-none focus:border-primary focus:glow-cyan transition"
            />
          </div>
        </div>

        <div className="overflow-x-auto relative">
          {isLoading && (
            <div className="absolute inset-0 bg-background/60 flex items-center justify-center z-10">
              <Loader2 className="size-5 animate-spin text-primary" />
            </div>
          )}
          <table className="w-full font-mono text-xs">
            <thead className="bg-secondary/40 text-muted-foreground tracking-widest">
              <tr>
                <th className="text-left p-3 font-normal">DATE</th>
                <th className="text-left p-3 font-normal">ID</th>
                <th className="text-left p-3 font-normal">TITLE</th>
                <th className="text-left p-3 font-normal">SOURCE</th>
                <th className="text-left p-3 font-normal">CATEGORY</th>
                <th className="text-left p-3 font-normal">SCORE</th>
                <th className="text-left p-3 font-normal">SUMMARY</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row: any) => (
                <tr key={row.id} className="border-t border-border/40 hover:bg-secondary/30 transition">
                  <td className="p-3 text-muted-foreground whitespace-nowrap">{row.date}</td>
                  <td className="p-3 text-primary">{row.id.slice(0, 8)}</td>
                  <td className="p-3 text-foreground max-w-xs">
                    {row.url
                      ? <a href={row.url} target="_blank" rel="noreferrer" className="hover:text-primary transition truncate block">{row.title}</a>
                      : <span className="truncate block">{row.title}</span>}
                  </td>
                  <td className="p-3 text-muted-foreground whitespace-nowrap">{row.source}</td>
                  <td className="p-3"><span className="px-1.5 py-0.5 border border-primary/30 text-primary">{row.category}</span></td>
                  <td className="p-3"><ScoreBadge score={row.score} /></td>
                  <td className="p-3 text-muted-foreground max-w-md truncate">{row.summary}</td>
                </tr>
              ))}
              {rows.length === 0 && !isLoading && (
                <tr><td colSpan={7} className="p-8 text-muted-foreground">&gt; No matching records.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between p-3 border-t border-border font-mono text-xs">
          <div className="text-muted-foreground">
            {rows.length > 0
              ? `ROW ${(page * PAGE_SIZE + 1).toLocaleString()}–${Math.min((page + 1) * PAGE_SIZE, total).toLocaleString()} OF ${total.toLocaleString()}`
              : "NO RECORDS"}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="p-1.5 border border-border hover:border-primary hover:text-primary disabled:opacity-30 transition"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-muted-foreground">PAGE {page + 1}/{totalPages.toLocaleString()}</span>
            <button
              onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="p-1.5 border border-border hover:border-primary hover:text-primary disabled:opacity-30 transition"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
