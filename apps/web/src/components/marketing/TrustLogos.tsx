import { Github, Newspaper, MessageCircle, FileText, Building2 } from "lucide-react";

const SOURCES = [
  { name: "GitHub", icon: Github },
  { name: "Hacker News", icon: Newspaper },
  { name: "Reddit", icon: MessageCircle },
  { name: "arXiv", icon: FileText },
  { name: "SEC", icon: Building2 },
  { name: "X / Twitter", label: "𝕏" },
];

export function TrustLogos() {
  return (
    <section className="border-y border-[var(--color-border)] bg-white py-10">
      <div className="mx-auto max-w-7xl w-full px-4 sm:px-6 overflow-hidden">
        <p className="text-center text-[13px] font-medium text-[var(--color-muted-foreground)] mb-8 uppercase tracking-wider">
          Ingesting intelligence from
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6">
          {SOURCES.map((s) => (
            <div
              key={s.name}
              className="flex items-center gap-2.5 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] transition"
            >
              {"icon" in s && s.icon ? (
                <s.icon className="size-5 opacity-60" />
              ) : (
                <span className="text-lg font-bold opacity-60">{s.label}</span>
              )}
              <span className="text-sm font-semibold">{s.name}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
