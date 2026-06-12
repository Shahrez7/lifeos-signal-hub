import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Activity, Database, Radio, LineChart, FileStack, Archive, LogOut, Bot, Lightbulb, Network, ScrollText } from "lucide-react";
import { systemStats } from "@/lib/mock-data";
import lifeosMark from "@/assets/lifeos-mark.svg";

const TOKEN_KEY = "lifeos-session-token";

const nav = [
  { to: "/", label: "Dashboard", icon: Activity },
  { to: "/signals", label: "Signals", icon: Radio },
  { to: "/trends", label: "Trends", icon: LineChart },
  { to: "/content", label: "Content", icon: FileStack },
  { to: "/archive", label: "Archive", icon: Archive },
  { to: "/agents",       label: "Agents",       icon: Bot },
  { to: "/opportunities", label: "Opps",        icon: Lightbulb },
  { to: "/ecosystem",    label: "Ecosystem",    icon: Network },
  { to: "/arxiv",        label: "arXiv",        icon: ScrollText },
];

export function AppShell() {
  const path = useRouterState({ select: (s) => s.location.pathname });

  const handleSignOut = async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    localStorage.removeItem(TOKEN_KEY);
    window.location.href = "/";
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top bar */}
      <header className="border-b border-border bg-card/50 backdrop-blur-md sticky top-0 z-40">
        <div className="flex items-center justify-between px-4 h-12 font-mono text-xs">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <img src={lifeosMark} alt="" className="size-5 logo-glow" />
              <span className="font-display text-base tracking-tight text-foreground">LifeOS<span className="text-primary">/</span>Archive</span>
            </div>
            <div className="hidden md:flex items-center gap-4 text-muted-foreground">
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-accent pulse-dot" />
                <span className="text-accent text-glow-acid">{systemStats.status}</span>
              </span>
              <span>UPTIME <span className="text-foreground">{systemStats.uptime}</span></span>
              <span>LAST_INGEST <span className="text-foreground">{systemStats.lastIngest}</span></span>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-muted-foreground">
            <span>SIG_PROCESSED <span className="text-primary">{systemStats.signalsProcessed.toLocaleString()}</span></span>
            <span>v2.4.1</span>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1 px-2 py-1 border border-border hover:border-destructive hover:text-destructive transition"
              title="Sign out"
            >
              <LogOut className="size-3" /> EXIT
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Sidebar */}
        <aside className="w-56 border-r border-border bg-card/30 hidden md:flex flex-col">
          <div className="p-3 font-mono text-[10px] text-muted-foreground tracking-widest">// NAVIGATION</div>
          <nav className="flex flex-col gap-1 px-2">
            {nav.map((item) => {
              const active = item.to === "/" ? path === "/" : path.startsWith(item.to);
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`group relative flex items-center gap-3 px-3 py-2 rounded-sm font-mono text-sm transition ${
                    active
                      ? "bg-secondary text-primary text-glow-cyan border-l-2 border-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50 border-l-2 border-transparent"
                  }`}
                >
                  <Icon className="size-4" />
                  <span>{item.label}</span>
                  {active && <span className="ml-auto text-primary text-xs">●</span>}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto p-3 font-mono text-[10px] text-muted-foreground border-t border-border">
            <div className="flex items-center gap-2 mb-1">
              <Database className="size-3" />
              <span>INGESTION_PIPE</span>
            </div>
            <div className="text-accent text-glow-acid">RUNNING ▸ 47/min</div>
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
