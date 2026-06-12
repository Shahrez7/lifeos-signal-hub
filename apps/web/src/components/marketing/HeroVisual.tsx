"use client";

import { TrendingUp, Sparkles, Zap, BarChart3 } from "lucide-react";
import { ScoreBar } from "@/components/ScoreBar";

const SIGNALS = [
  { title: "MCP adoption accelerates across enterprise stacks", score: 84, cat: "Infrastructure", trend: "+42%" },
  { title: "New agent orchestration patterns from major labs", score: 76, cat: "Agents", trend: "+18%" },
  { title: "Open-source RAG frameworks consolidate", score: 71, cat: "OSS", trend: "Rising" },
];

const CHART_BARS = [40, 55, 45, 70, 65, 85, 78, 92];

export function HeroVisual() {
  return (
    /* Padding gives floating cards + shadows room without clipping */
    <div className="w-full min-w-0 max-w-[560px] mx-auto py-4 pl-4 pr-6 sm:py-5 sm:pl-5 sm:pr-8 lg:mx-0 lg:ml-auto lg:pr-10">
      <div className="relative w-full aspect-[4/3] min-h-[340px] sm:min-h-[380px] lg:min-h-[400px]">
        {/* Main dashboard panel */}
        <div className="absolute inset-4 top-0 flex flex-col rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-float)] animate-fade-in">
          <div className="flex shrink-0 items-center justify-between px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-muted)]/50 rounded-t-[var(--radius-xl)]">
            <div className="flex items-center gap-2 min-w-0">
              <div className="size-2 shrink-0 rounded-full bg-[var(--color-success)] pulse-live" />
              <span className="text-xs font-semibold text-[var(--color-foreground)]">Signal Intelligence</span>
            </div>
            <span className="shrink-0 text-[10px] font-medium text-[var(--color-muted-foreground)] px-2 py-0.5 rounded-full bg-white border border-[var(--color-border)]">
              Live
            </span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-b-[var(--radius-xl)] p-4">
            <div className="min-h-0 flex-1 space-y-3">
              {SIGNALS.map((s, i) => (
                <div
                  key={i}
                  className="flex gap-3 p-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white hover:border-[var(--color-accent)]/30 transition min-w-0"
                >
                  <div className="size-9 shrink-0 rounded-lg gradient-icon flex items-center justify-center">
                    <Zap className="size-4 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--color-accent-muted)] text-[var(--color-accent)]">
                        {s.cat}
                      </span>
                      <span className="text-[10px] text-[var(--color-success)] font-medium">{s.trend}</span>
                    </div>
                    <p className="text-xs font-semibold text-[var(--color-foreground)] line-clamp-1">{s.title}</p>
                    <div className="mt-1.5">
                      <ScoreBar score={s.score} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex h-16 shrink-0 items-end gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-gradient-to-r from-[var(--color-accent-muted)] to-[var(--color-ai-muted)] px-3 pb-2">
              {CHART_BARS.map((h, i) => (
                <div
                  key={i}
                  className="flex-1 min-w-0 rounded-t-sm bg-gradient-to-t from-[var(--color-accent)] to-[var(--color-ai)] opacity-80"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Floating cards — original offsets; shadows render outside, no clip wrapper */}
        <div className="absolute -left-2 top-12 z-10 w-[200px] max-w-[calc(100%-1rem)] rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-3 shadow-[var(--shadow-float)] animate-float hidden sm:block">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="size-3.5 text-[var(--color-warning)]" />
            <span className="text-[10px] font-bold text-[var(--color-warning)]">SIGNAL SPIKE</span>
          </div>
          <p className="text-xs font-semibold text-[var(--color-foreground)]">Trend +42% this week</p>
        </div>

        <div
          className="absolute -right-4 top-24 z-10 w-[180px] max-w-[calc(100%-1rem)] rounded-[var(--radius-lg)] border border-[var(--color-ai)]/20 bg-[var(--color-ai-muted)] p-3 shadow-[var(--shadow-float)] animate-float hidden sm:block"
          style={{ animationDelay: "1s" }}
        >
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="size-3.5 text-[var(--color-ai)]" />
            <span className="text-[10px] font-bold text-[var(--color-ai)]">AI BRIEF READY</span>
          </div>
          <p className="text-xs text-[var(--color-foreground)]">Operator action generated</p>
        </div>

        <div
          className="absolute right-0 bottom-4 z-10 w-[190px] max-w-[calc(100%-1rem)] rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-3 shadow-[var(--shadow-float)] animate-float hidden md:block"
          style={{ animationDelay: "2s" }}
        >
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className="size-3.5 text-[var(--color-accent)]" />
            <span className="text-[10px] font-bold text-[var(--color-accent)]">RESEARCH</span>
          </div>
          <p className="text-xs font-semibold text-[var(--color-foreground)]">Weekly digest compiled</p>
        </div>
      </div>
    </div>
  );
}
