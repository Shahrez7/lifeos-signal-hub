import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import lifeosMark from "@/assets/lifeos-mark.svg";

const TOKEN_KEY = "lifeos-session-token";
const AUTH_BASE = "/api/auth";

let originalFetch: typeof fetch | null = null;
function installAuthFetch(token: string | null) {
  if (typeof window === "undefined") return;
  if (!originalFetch) originalFetch = window.fetch.bind(window);
  if (!token) {
    window.fetch = originalFetch;
    return;
  }
  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
    const isLocal = url && (url.startsWith("/") || url.startsWith(window.location.origin));
    if (isLocal) {
      const headers = new Headers((init as RequestInit).headers || {});
      if (!headers.has("authorization")) headers.set("authorization", `Bearer ${token}`);
      return originalFetch!(input, { ...(init as RequestInit), headers });
    }
    return originalFetch!(input, init as RequestInit);
  };
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
    if (!token) {
      setLoading(false);
      return;
    }
    fetch(`${AUTH_BASE}/get-session`, {
      headers: { authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data: unknown) => {
        if ((data as { session?: unknown } | null)?.session) {
          installAuthFetch(token);
          setAuthed(true);
        } else {
          localStorage.removeItem(TOKEN_KEY);
        }
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background font-mono text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin mr-2 text-primary" />
        <span>[SYS] booting LifeOS shell…</span>
      </div>
    );
  }

  if (!authed) {
    return <LoginScreen onSuccess={(token) => {
      installAuthFetch(token);
      setAuthed(true);
    }} />;
  }
  return <>{children}</>;
}

function LoginScreen({ onSuccess }: { onSuccess: (token: string) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const endpoint = mode === "signin"
        ? `${AUTH_BASE}/sign-in/email`
        : `${AUTH_BASE}/sign-up/email`;
      const body = mode === "signin"
        ? { email, password }
        : { email, password, name: name || email.split("@")[0] };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({})) as { token?: string; message?: string; error?: string };

      if (!res.ok) {
        throw new Error(data.message ?? data.error ?? `Authentication failed (${res.status})`);
      }
      const token = data.token;
      if (!token) throw new Error("No session token returned");
      localStorage.setItem(TOKEN_KEY, token);
      onSuccess(token);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden">
      <div className="grid-bg absolute inset-0 opacity-30 pointer-events-none" />
      <div className="relative w-full max-w-md mx-4 border border-border bg-card/60 backdrop-blur p-6 font-mono">
        <div className="flex items-center gap-3 mb-1">
          <img src={lifeosMark} alt="" className="size-8 logo-glow" />
          <span className="font-display text-xl">LifeOS<span className="text-primary">/</span>Archive</span>
        </div>
        <div className="text-[10px] tracking-widest text-muted-foreground">// OPERATOR_AUTH_REQUIRED</div>

        <form onSubmit={submit} className="mt-6 space-y-3">
          {mode === "signup" && (
            <div>
              <label className="text-[10px] text-muted-foreground tracking-widest">OPERATOR_NAME</label>
              <input
                type="text" value={name} onChange={(e) => setName(e.target.value)}
                className="w-full bg-background border border-border px-3 py-2 mt-1 text-sm focus:outline-none focus:border-primary transition"
                placeholder="operator"
              />
            </div>
          )}
          <div>
            <label className="text-[10px] text-muted-foreground tracking-widest">EMAIL</label>
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-background border border-border px-3 py-2 mt-1 text-sm focus:outline-none focus:border-primary focus:glow-cyan transition"
              placeholder="root@lifeos"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground tracking-widest">PASSWORD</label>
            <input
              type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-background border border-border px-3 py-2 mt-1 text-sm focus:outline-none focus:border-primary focus:glow-cyan transition"
              placeholder="••••••••"
            />
          </div>

          {err && <div className="text-xs text-destructive border border-destructive/50 px-2 py-1.5">[ERR] {err}</div>}

          <button
            type="submit" disabled={busy}
            className="w-full border border-primary text-primary px-4 py-2 text-sm hover:bg-primary hover:text-primary-foreground transition glow-cyan disabled:opacity-50"
          >
            {busy ? "▸ AUTHENTICATING…" : mode === "signin" ? "▸ AUTHENTICATE" : "▸ REGISTER_OPERATOR"}
          </button>

          <button
            type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="w-full text-[11px] text-muted-foreground hover:text-primary transition"
          >
            {mode === "signin" ? "» No credentials? register operator" : "» Existing operator? sign in"}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-border text-[10px] text-muted-foreground leading-relaxed">
          &gt; First registered operator is auto-promoted to <span className="text-accent">admin</span>.<br />
          &gt; Subsequent operators default to <span className="text-foreground">viewer</span>.
        </div>
      </div>
    </div>
  );
}
