import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { EntityWeekChart } from "@/components/EntityWeekChart";
import { getEntityTrendDetail } from "@/lib/dashboard.functions";

export const Route = createFileRoute("/trends/entities/$entityId")({
  head: ({ params }) => ({
    meta: [{ title: `Entity — ${params.entityId.slice(0, 8)}… — LifeOS Archive` }],
  }),
  component: EntityTrendDetailPage,
});

function EntityTrendDetailPage() {
  const { entityId } = Route.useParams();
  const fetchDetail = useServerFn(getEntityTrendDetail);

  const { data: payload, isLoading, error } = useQuery({
    queryKey: ["entity-trend-detail", entityId],
    queryFn: () => fetchDetail({ data: { id: entityId } }),
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 flex items-center gap-3 font-mono text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> [SYS] loading entity cohort…
      </div>
    );
  }

  if (error || !payload) {
    throw notFound();
  }

  const { entity, weekly, rollup, signals: linked } = payload;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
      <div className="font-mono text-xs">
        <Link to="/trends" search={{ tab: "entities" }} className="text-muted-foreground hover:text-primary transition">
          &lt; Back to entities
        </Link>
      </div>

      <div>
        <div className="font-mono text-[10px] text-primary tracking-widest uppercase">{entity.kind}</div>
        <h1 className="font-display text-3xl mt-1 text-foreground">{entity.name}</h1>
      </div>

      <Panel title="TREND // SIGNAL_VOLUME" meta={`${weekly.length} wks`}>
        <div className="p-4">
          <EntityWeekChart data={weekly} />
        </div>
      </Panel>

      {rollup && (
        <Panel title={`INTELLIGENCE_ROLLUP // ${rollup.weekIso}`} meta="LLM">
          <article className="p-5 font-mono text-sm whitespace-pre-wrap text-foreground leading-relaxed border-t border-border">
            {rollup.summaryMd}
          </article>
          <p className="px-5 pb-4 font-mono text-[10px] text-muted-foreground border-t border-border pt-3">
            Generated {(typeof rollup.generatedAt === "string"
              ? rollup.generatedAt
              : rollup.generatedAt instanceof Date
                ? rollup.generatedAt.toISOString()
                : ""
            ).slice(0, 10)}
            · model {rollup.model ?? "—"}
          </p>
        </Panel>
      )}

      <Panel title={`SIGNAL_LINKS // ${linked.length} shown`} meta={entity.name}>
        <div className="divide-y divide-border">
          {linked.length === 0 && (
            <div className="p-8 font-mono text-sm text-muted-foreground">
              No linked signals — run ingestion; worker POST /entities/assign clears backlog.
            </div>
          )}
          {linked.map((row) => (
            <div key={`${row.id}-${row.role}`} className="p-4 flex items-start gap-4 hover:bg-secondary/30 transition">
              <div className="font-mono text-[10px] text-muted-foreground w-28 shrink-0">{row.ingestedAt ? new Date(row.ingestedAt).toISOString().slice(0, 10) : "—"}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <a
                    href={row.url || "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-foreground hover:text-primary transition leading-snug"
                  >
                    {row.title}
                  </a>
                  <span className="font-mono text-[10px] text-primary shrink-0">{row.role}</span>
                </div>
                <div className="mt-1 font-mono text-[10px] text-muted-foreground">{row.category}</div>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
