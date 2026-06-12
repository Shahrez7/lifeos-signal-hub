import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Panel } from "@/components/ui/panel";
import {
  getContentItems,
  getSignalsForPicker,
  generateWeeklyNewsletter,
  generateContent,
  regenerateContentItem,
  sendContentEmail,
} from "@/lib/content.functions";
import { getPersona, setPersona, getWeeklySelectionIds } from "@/lib/selection.functions";
import {
  RefreshCw, Linkedin, FileText, Plus, Mail,
  Download, Twitter, BookOpen, Newspaper, Eye, CalendarCheck,
  ChevronDown, ChevronUp, X,
} from "lucide-react";

export const Route = createFileRoute("/content")({
  head: () => ({ meta: [{ title: "Content Engine — LifeOS Archive" }] }),
  component: ContentPage,
});

type ContentRow = {
  id:          string;
  type:        string;
  title:       string;
  status:      string;
  bodyMd:      string | null;
  weekIso:     string | null;
  meta:        { model: string; costUsd: number; signalCount: number; debateScore?: number; debateSubscores?: Record<string, number>; canonicalCount?: number };
  createdAt:   string;
  updatedAt:   string;
  publishedAt: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  pending:    "text-muted-foreground border-muted-foreground/40 bg-muted/30",
  generating: "text-[oklch(0.85_0.18_90)] border-[oklch(0.85_0.18_90)]/40 bg-[oklch(0.85_0.18_90)]/10",
  ready:      "text-accent text-glow-acid border-accent/40 bg-accent/10",
  published:  "text-primary text-glow-cyan border-primary/40 bg-primary/10",
  failed:     "text-destructive border-destructive/40 bg-destructive/10",
};

const TYPE_ICON = {
  newsletter:       Newspaper,
  linkedin_post:    Linkedin,
  linkedin_article: BookOpen,
  x_post:           Twitter,
  research_article: FileText,
};
const TYPE_LABEL: Record<string, string> = {
  newsletter:       "NEWSLETTER",
  linkedin_post:    "LINKEDIN POST",
  linkedin_article: "LINKEDIN ARTICLE",
  x_post:           "X THREAD",
  research_article: "RESEARCH",
};

const CONTENT_TYPES = [
  { type: "newsletter" as const,       label: "Newsletter",       icon: Newspaper, description: "Weekly signal brief — 7 sections, full analysis",               colorClass: "text-primary border-primary" },
  { type: "linkedin_post" as const,    label: "LinkedIn Post",    icon: Linkedin,  description: "Single-signal — thesis + implications + sources",              colorClass: "text-[oklch(0.65_0.16_230)] border-[oklch(0.65_0.16_230)]" },
  { type: "linkedin_article" as const, label: "LinkedIn Article", icon: BookOpen,  description: "Long-form — ecosystem map + strategic positioning",             colorClass: "text-[oklch(0.65_0.16_230)] border-[oklch(0.65_0.16_230)]" },
  { type: "x_post" as const,           label: "X Thread",         icon: Twitter,   description: "5-tweet thread — thesis, winners/losers, builder take",        colorClass: "text-foreground border-border" },
  { type: "research_article" as const, label: "Research Brief",   icon: FileText,  description: "Deep-dive — 7 sections, sourced, 2000w+",                      colorClass: "text-accent border-accent" },
] as const;

type ContentType = typeof CONTENT_TYPES[number]["type"];

const PERSONAS = ["founder", "investor", "agency", "enterprise", "developer", "researcher"] as const;
const PERSONA_LABELS: Record<string, string> = {
  founder:    "Founder — what to build, what markets are opening",
  investor:   "Investor — market timing, valuations, who benefits",
  agency:     "Agency — new service lines, pricing leverage, pitches",
  enterprise: "Enterprise — operational risk, vendor displacement",
  developer:  "Developer — tools to evaluate, what to build with",
  researcher: "Researcher — research directions, methodology gaps",
};

function ContentPage() {
  const qc             = useQueryClient();
  const fetchItems     = useServerFn(getContentItems);
  const fetchSignals   = useServerFn(getSignalsForPicker);
  const fetchCanonical = useServerFn(getWeeklySelectionIds);
  const genNews        = useServerFn(generateWeeklyNewsletter);
  const genContent     = useServerFn(generateContent);
  const regen          = useServerFn(regenerateContentItem);
  const sendEmail      = useServerFn(sendContentEmail);
  const fetchPersona   = useServerFn(getPersona);
  const updatePersona  = useServerFn(setPersona);

  const [filterType, setFilterType]         = useState<string | null>(null);
  const [generatingType, setGeneratingType] = useState<ContentType | null>(null);
  const [pickerOpen, setPickerOpen]         = useState(false);
  const [selectedIds, setSelectedIds]       = useState<Set<string>>(new Set());

  const { data: currentPersona = "founder" } = useQuery({
    queryKey: ["persona"],
    queryFn:  () => fetchPersona(),
    staleTime: 60_000,
  });

  const { data: pickerSignals = [] } = useQuery({
    queryKey: ["signals-picker"],
    queryFn:  () => fetchSignals({ data: { limit: 50 } }) as Promise<any[]>,
    enabled:  pickerOpen,
    staleTime: 60_000,
  });

  const { data: canonicalEntries = [] } = useQuery({
    queryKey: ["weekly-selection-ids"],
    queryFn:  () => fetchCanonical({ data: {} }) as Promise<any[]>,
    enabled:  pickerOpen,
    staleTime: 60_000,
  });

  const canonicalIds     = useMemo(() => new Set((canonicalEntries as any[]).map((e) => e.id)), [canonicalEntries]);
  const canonicalSignals = useMemo(() => (pickerSignals as any[]).filter((s) => canonicalIds.has(s.id)),  [pickerSignals, canonicalIds]);
  const allOtherSignals  = useMemo(() => (pickerSignals as any[]).filter((s) => !canonicalIds.has(s.id)), [pickerSignals, canonicalIds]);

  const { data: items = [] as ContentRow[], isLoading } = useQuery({
    queryKey: ["content-items"],
    queryFn:  () => fetchItems({ data: {} }) as Promise<ContentRow[]>,
    refetchInterval: 10_000,
  });

  const genMutation = useMutation({
    mutationFn: async (type: ContentType) => {
      setGeneratingType(type);
      const ids = selectedIds.size > 0 ? Array.from(selectedIds) : undefined;
      if (type === "newsletter") return genNews({ data: {} });
      return genContent({ data: { contentType: type, signalIds: ids } });
    },
    onSettled: () => {
      setGeneratingType(null);
      qc.invalidateQueries({ queryKey: ["content-items"] });
    },
  });

  const personaMutation = useMutation({
    mutationFn: (persona: string) => updatePersona({ data: { persona: persona as any } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["persona"] }),
  });

  const regenMutation = useMutation({
    mutationFn: (id: string) => regen({ data: { id } }),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ["content-items"] }),
  });

  const emailMutation = useMutation({
    mutationFn: (id: string) => sendEmail({ data: { id } }),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ["content-items"] }),
  });

  function downloadMd(item: ContentRow) {
    const blob = new Blob([item.bodyMd ?? ""], { type: "text/markdown" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `${item.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openPreview(item: ContentRow) {
    const html = item.bodyMd
      ? `<pre style="font-family:sans-serif;white-space:pre-wrap;padding:2rem">${item.bodyMd}</pre>`
      : "<p>No content</p>";
    const win = window.open("", "_blank");
    win?.document.write(html);
    win?.document.close();
  }

  function toggleSignal(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const filteredItems = filterType ? items.filter((i: any) => i.type === filterType) : items;

  return (
    <div className="p-4 md:p-6 space-y-4">
      {/* Header */}
      <div>
        <div className="font-mono text-xs text-primary text-glow-cyan tracking-widest">// CONTENT_ENGINE</div>
        <h1 className="font-display text-4xl mt-1">Generation pipeline</h1>
        <p className="font-mono text-sm text-muted-foreground mt-1">
          &gt; {items.length} items · {items.filter((i: any) => i.status === "ready").length} ready · {items.filter((i: any) => i.status === "published").length} published
        </p>
      </div>

      {/* Persona selector */}
      <Panel title="PERSONA // FRAMING">
        <div className="p-3 flex flex-wrap gap-2 items-start">
          {PERSONAS.map((p) => (
            <button
              key={p}
              onClick={() => personaMutation.mutate(p)}
              className={`flex flex-col gap-0.5 px-3 py-2 border font-mono text-[10px] text-left transition ${
                currentPersona === p
                  ? "border-primary text-primary bg-primary/10"
                  : "border-border text-muted-foreground hover:border-foreground/30"
              }`}
            >
              <span className="tracking-wider">{p.toUpperCase()}</span>
              <span className="text-muted-foreground normal-case leading-relaxed" style={{ fontSize: 9 }}>
                {PERSONA_LABELS[p].split(" — ")[1]}
              </span>
            </button>
          ))}
        </div>
      </Panel>

      {/* Generation panel */}
      <Panel title="GENERATE // SELECT_TYPE">
        <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {CONTENT_TYPES.map(({ type, label, icon: Icon, description, colorClass }) => {
            const isActive = generatingType === type;
            return (
              <button
                key={type}
                onClick={() => genMutation.mutate(type)}
                disabled={genMutation.isPending}
                className={`flex flex-col gap-2 p-3 border ${colorClass} hover:bg-white/5 transition text-left disabled:opacity-40 group`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`size-4 ${colorClass.split(" ")[0]}`} />
                  <span className={`font-mono text-xs tracking-wider ${colorClass.split(" ")[0]}`}>
                    {isActive ? "GENERATING…" : label.toUpperCase()}
                  </span>
                  {isActive && <span className="cursor-blink ml-auto" />}
                </div>
                <p className="font-mono text-[10px] text-muted-foreground leading-relaxed">{description}</p>
                <div className={`mt-auto flex items-center gap-1 font-mono text-[10px] ${colorClass.split(" ")[0]} opacity-0 group-hover:opacity-100 transition`}>
                  <Plus className="size-2.5" /> GENERATE
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      {/* Signal picker — two-section: canonical set + all signals override */}
      <div className="border border-border bg-card">
        <button
          onClick={() => setPickerOpen((o) => !o)}
          className="w-full flex items-center justify-between px-4 py-2.5 font-mono text-xs text-muted-foreground hover:text-foreground transition"
        >
          <span className="flex items-center gap-2">
            <span className="text-primary">// SIGNAL_PICKER</span>
            {selectedIds.size > 0
              ? <span className="text-destructive">{selectedIds.size} SELECTED — OVERRIDE</span>
              : <span className="text-accent">AUTO · using canonical weekly set</span>}
          </span>
          <span className="flex items-center gap-1 text-[10px]">
            {pickerOpen ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
            {pickerOpen ? "COLLAPSE" : "EXPAND"}
          </span>
        </button>

        {!pickerOpen && (
          <div className="px-4 py-2 font-mono text-[11px] text-muted-foreground border-t border-border/40 flex items-center gap-2">
            {selectedIds.size === 0
              ? <span>&gt; Using this week's top signals automatically. Expand to override.</span>
              : <span>&gt; {selectedIds.size} signal{selectedIds.size > 1 ? "s" : ""} pinned — generation will use exactly these.</span>}
            {selectedIds.size > 0 && (
              <button onClick={() => setSelectedIds(new Set())} className="text-destructive hover:underline ml-1">
                clear override
              </button>
            )}
          </div>
        )}

        {pickerOpen && (
          <div className="border-t border-border divide-y divide-border/60">
            {/* Section 1: canonical set */}
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="text-accent tracking-widest">THIS WEEK'S SIGNALS — recommended · auto-used when nothing selected</span>
                {selectedIds.size > 0 && (
                  <button onClick={() => setSelectedIds(new Set())} className="flex items-center gap-1 text-destructive hover:underline">
                    <X className="size-3" /> clear override ({selectedIds.size})
                  </button>
                )}
              </div>
              <div className="space-y-1">
                {canonicalSignals.length === 0 && (
                  <div className="font-mono text-[11px] text-muted-foreground py-2 px-3 border border-border/40">
                    No canonical set for this week — run <span className="text-accent">RUN_SELECTION</span> on the dashboard first.
                  </div>
                )}
                {canonicalSignals.map((s: any) => {
                  const sel = selectedIds.has(s.id);
                  return (
                    <button
                      key={s.id}
                      onClick={() => toggleSignal(s.id)}
                      className={`w-full text-left flex items-center gap-3 px-3 py-2 border transition ${
                        sel
                          ? "border-destructive/60 bg-destructive/10 text-foreground"
                          : "border-accent/25 bg-accent/5 hover:border-accent/60 text-foreground"
                      }`}
                    >
                      <div className={`size-2.5 shrink-0 rounded-sm border ${sel ? "border-destructive bg-destructive" : "border-accent bg-accent/50"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="font-mono text-xs truncate">{s.title}</div>
                        <div className="flex gap-2 mt-0.5 font-mono text-[10px] text-muted-foreground">
                          <span className="text-accent">{s.score}</span>
                          <span>{s.category}</span>
                          {s.source && <span>· {s.source}</span>}
                        </div>
                      </div>
                      <span className={`font-mono text-[9px] shrink-0 ${sel ? "text-destructive" : "text-accent/60"}`}>
                        {sel ? "OVERRIDE" : "CANONICAL"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 2: all signals (override) */}
            <div className="p-3 space-y-2">
              <div className="font-mono text-[10px] text-muted-foreground tracking-widest">
                ALL SIGNALS — select any to use instead of the canonical set
              </div>
              <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                {allOtherSignals.map((s: any) => {
                  const sel = selectedIds.has(s.id);
                  return (
                    <button
                      key={s.id}
                      onClick={() => toggleSignal(s.id)}
                      className={`w-full text-left flex items-start gap-3 px-3 py-2 border transition ${
                        sel
                          ? "border-accent bg-accent/10 text-foreground"
                          : "border-border hover:border-foreground/30 text-muted-foreground"
                      }`}
                    >
                      <div className={`mt-0.5 size-3 shrink-0 border ${sel ? "border-accent bg-accent" : "border-muted-foreground"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="font-mono text-xs truncate">{s.title}</div>
                        <div className="flex gap-2 mt-0.5 font-mono text-[10px] text-muted-foreground">
                          <span className="text-accent">{s.score}</span>
                          <span>{s.category}</span>
                          {s.source && <span>· {s.source}</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-mono text-xs text-muted-foreground">FILTER:</span>
        <button
          onClick={() => setFilterType(null)}
          className={`px-2 py-1 font-mono text-[10px] border transition ${!filterType ? "border-primary text-primary" : "border-border text-muted-foreground hover:border-foreground/30"}`}
        >
          ALL ({items.length})
        </button>
        {CONTENT_TYPES.map(({ type }) => {
          const count = items.filter((i: any) => i.type === type).length;
          if (count === 0) return null;
          return (
            <button
              key={type}
              onClick={() => setFilterType(filterType === type ? null : type)}
              className={`px-2 py-1 font-mono text-[10px] border transition ${filterType === type ? "border-primary text-primary" : "border-border text-muted-foreground hover:border-foreground/30"}`}
            >
              {TYPE_LABEL[type]} ({count})
            </button>
          );
        })}
      </div>

      {/* Items grid */}
      <div className="grid lg:grid-cols-3 gap-4">
        {isLoading && (
          <div className="col-span-3 p-8 font-mono text-sm text-muted-foreground text-center">
            &gt; Loading content items...<span className="cursor-blink" />
          </div>
        )}
        {!isLoading && filteredItems.length === 0 && (
          <div className="col-span-3 p-8 font-mono text-sm text-muted-foreground">
            <div className="text-primary">$ ls ./content_items/</div>
            <div className="mt-2">&gt; No items yet. Select a type above to generate.</div>
          </div>
        )}
        {filteredItems.map((item: any) => {
          const Icon        = TYPE_ICON[item.type as keyof typeof TYPE_ICON] ?? FileText;
          const debateScore = item.meta?.debateScore;
          return (
            <Panel
              key={item.id}
              title={`${TYPE_LABEL[item.type] ?? item.type.toUpperCase()} // ${item.id.slice(0, 8)}`}
              meta={item.status === "generating" ? "▋ STREAMING" : "IDLE"}
            >
              <div className="p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <Icon className="size-5 text-primary shrink-0 mt-0.5" />
                  <h3 className="font-display text-base leading-tight">{item.title}</h3>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className={`inline-flex items-center gap-2 px-2 py-1 border font-mono text-[10px] tracking-wider ${STATUS_STYLE[item.status] ?? ""}`}>
                    <span className="size-1.5 rounded-full bg-current" />
                    {item.status.toUpperCase()}
                    {item.status === "generating" && <span className="cursor-blink" />}
                  </div>
                  {(item.meta.canonicalCount ?? 0) > 0 && (
                    <div className="inline-flex items-center gap-1 px-2 py-1 border border-primary/30 text-primary font-mono text-[10px]">
                      <CalendarCheck className="size-2.5" /> {item.meta.canonicalCount} CANONICAL
                    </div>
                  )}
                  {debateScore != null && debateScore > 0 && (
                    <div className="inline-flex items-center gap-1 px-2 py-1 border border-accent/30 text-accent font-mono text-[10px]">
                      DEBATE {debateScore.toFixed(0)}
                    </div>
                  )}
                </div>
                {item.meta.debateSubscores && Object.keys(item.meta.debateSubscores).length > 0 && (
                  <div className="font-mono text-[10px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 -mt-1">
                    {Object.entries(item.meta.debateSubscores).map(([k, v]) => (
                      <span key={k}><span className="text-accent/70">{k}</span>={Number(v).toFixed(0)}</span>
                    ))}
                  </div>
                )}

                <div className="font-mono text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>UPDATED {new Date(item.updatedAt).toLocaleString()}</span>
                  {item.meta.costUsd > 0 && <span className="text-accent">${item.meta.costUsd.toFixed(4)}</span>}
                  {item.meta.signalCount > 0 && <span>{item.meta.signalCount} signals</span>}
                </div>

                {item.bodyMd && (
                  <div className="border border-border bg-background/50 p-3 max-h-40 overflow-y-auto font-mono text-xs leading-relaxed text-foreground/80 whitespace-pre-wrap">
                    {(item.bodyMd as string).slice(0, 500)}
                    {(item.bodyMd as string).length > 500 && "…"}
                  </div>
                )}

                <div className="grid grid-cols-4 gap-1 pt-1">
                  <button
                    onClick={() => regenMutation.mutate(item.id)}
                    disabled={regenMutation.isPending}
                    className="flex items-center justify-center gap-1 px-2 py-2 border border-border hover:border-primary hover:text-primary transition font-mono text-[10px] disabled:opacity-50"
                  >
                    <RefreshCw className="size-3" /> REGEN
                  </button>
                  <button
                    onClick={() => downloadMd(item)}
                    className="flex items-center justify-center gap-1 px-2 py-2 border border-border hover:border-primary hover:text-primary transition font-mono text-[10px]"
                  >
                    <Download className="size-3" /> MD
                  </button>
                  <button
                    onClick={() => openPreview(item)}
                    className="flex items-center justify-center gap-1 px-2 py-2 border border-border hover:border-primary hover:text-primary transition font-mono text-[10px]"
                  >
                    <Eye className="size-3" /> VIEW
                  </button>
                  <button
                    onClick={() => emailMutation.mutate(item.id)}
                    disabled={emailMutation.isPending || item.status !== "ready"}
                    className="flex items-center justify-center gap-1 px-2 py-2 border border-accent text-accent hover:bg-accent hover:text-accent-foreground transition font-mono text-[10px] glow-acid disabled:opacity-50"
                  >
                    <Mail className="size-3" />
                    {emailMutation.isPending ? "…" : "EMAIL"}
                  </button>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      {/* Agent run log */}
      <Panel title="GENERATION_LOG // AGENT_RUNS">
        <AgentRunLog />
      </Panel>
    </div>
  );
}

function AgentRunLog() {
  const { data: runs = [] } = useQuery({
    queryKey: ["agent-runs-content"],
    queryFn:  async () => {
      const resp = await fetch("/api/internal/agent-runs?workflow=content-generation&limit=20", {
        headers: { "x-internal-key": "" },
      });
      if (!resp.ok) return [];
      return resp.json() as Promise<any[]>;
    },
    refetchInterval: 15_000,
  });

  return (
    <div className="font-mono text-xs p-3 space-y-1 text-muted-foreground max-h-48 overflow-y-auto">
      {runs.length === 0 && <div>&gt; No generation runs yet.</div>}
      {runs.map((r: any) => (
        <div key={r.id} className="flex gap-3">
          <span className="text-muted-foreground/50">[{new Date(r.createdAt).toLocaleTimeString()}]</span>
          <span className={r.status === "success" ? "text-accent" : r.status === "failed" ? "text-destructive" : "text-primary"}>
            [{r.status.toUpperCase()}]
          </span>
          <span>{r.step}</span>
          {r.costUsd && <span className="text-accent">${Number(r.costUsd).toFixed(4)}</span>}
          {r.error && <span className="text-destructive">{r.error.slice(0, 80)}</span>}
        </div>
      ))}
      <div className="text-foreground cursor-blink">&gt; _</div>
    </div>
  );
}
