import { cn } from "@/lib/cn";
import { Github, Newspaper, MessageCircle, FileText, Building2, Twitter, Radio } from "lucide-react";

const SOURCE_MAP: Record<string, { label: string; color: string; bg: string; icon?: "github" | "hn" | "reddit" | "arxiv" | "sec" | "twitter" | "default" }> = {
  github: { label: "GH", color: "text-[#0f172a]", bg: "bg-[#f1f5f9]", icon: "github" },
  "hacker news": { label: "HN", color: "text-[#ea580c]", bg: "bg-[#fff7ed]", icon: "hn" },
  hackernews: { label: "HN", color: "text-[#ea580c]", bg: "bg-[#fff7ed]", icon: "hn" },
  reddit: { label: "RD", color: "text-[#dc2626]", bg: "bg-[#fef2f2]", icon: "reddit" },
  arxiv: { label: "AX", color: "text-[#7c3aed]", bg: "bg-[#f5f3ff]", icon: "arxiv" },
  sec: { label: "SEC", color: "text-[#1d4ed8]", bg: "bg-[#eff6ff]", icon: "sec" },
  twitter: { label: "X", color: "text-[#0f172a]", bg: "bg-[#f1f5f9]", icon: "twitter" },
  x: { label: "X", color: "text-[#0f172a]", bg: "bg-[#f1f5f9]", icon: "twitter" },
};

function matchSource(source: string) {
  const key = source.toLowerCase();
  for (const [k, v] of Object.entries(SOURCE_MAP)) {
    if (key.includes(k)) return v;
  }
  return { label: source.slice(0, 2).toUpperCase(), color: "text-[var(--color-accent)]", bg: "bg-[var(--color-accent-muted)]", icon: "default" as const };
}

const ICONS = {
  github: Github,
  hn: Newspaper,
  reddit: MessageCircle,
  arxiv: FileText,
  sec: Building2,
  twitter: Twitter,
  default: Radio,
};

export function SourceLogo({ source, size = "md" }: { source: string; size?: "sm" | "md" }) {
  const meta = matchSource(source);
  const Icon = ICONS[meta.icon ?? "default"];
  const dim = size === "sm" ? "size-9" : "size-11";

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] font-semibold",
        dim,
        meta.bg,
        meta.color,
      )}
      title={source}
    >
      <Icon className={size === "sm" ? "size-4" : "size-5"} />
    </div>
  );
}
