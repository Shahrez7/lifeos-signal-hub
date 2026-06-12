import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { checkEntitlement } from "@/lib/entitlements";
import { Lock } from "lucide-react";
import { ApiKeyForm } from "./ApiKeyForm";

export const metadata: Metadata = { title: "API Access" };
export const dynamic = "force-dynamic";

export default async function ApiSettingsPage() {
  const session = await requireSession();
  const userId = session.user.id;
  const hasApiAccess = await checkEntitlement(userId, "hasApiAccess");

  if (!hasApiAccess) {
    return (
      <>
        <h2 className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest">API ACCESS</h2>
        <div className="border border-[var(--color-border)] bg-[var(--color-card)] p-8 text-center space-y-4">
          <Lock className="size-8 mx-auto text-[var(--color-primary)]/30" />
          <div className="font-mono text-sm text-[var(--color-foreground)]">API access is available on Pro and above</div>
          <p className="text-sm text-[var(--color-muted-foreground)]">Upgrade to get programmatic access to signals, trends, and watchlists.</p>
          <Link
            href="/pricing"
            className="inline-block px-6 py-2.5 border border-[var(--color-primary)] text-[var(--color-primary)] font-mono text-sm hover:bg-[var(--color-primary)] hover:text-[var(--color-primary-foreground)] transition"
          >
            View pricing →
          </Link>
        </div>
      </>
    );
  }

  const profile = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId) });
  const existingKey = profile?.apiKey ?? null;

  return (
    <>
      <h2 className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest">API ACCESS</h2>
      <ApiKeyForm existingKey={existingKey} />

      {/* Quick start */}
      <div className="border border-[var(--color-border)] bg-[var(--color-card)] p-5 space-y-3">
        <div className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest">QUICK START</div>
        <pre className="bg-[var(--color-background)] border border-[var(--color-border)] p-4 text-xs font-mono text-[var(--color-foreground)] overflow-x-auto">{`curl https://your-domain.com/api/v1/signals \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json"`}</pre>
      </div>

      {/* Endpoints */}
      <div className="border border-[var(--color-border)] bg-[var(--color-card)] p-5 space-y-3">
        <div className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest">AVAILABLE ENDPOINTS</div>
        <div className="space-y-2 font-mono text-xs">
          {[
            ["GET", "/api/v1/signals",  "Paginated signal feed"],
            ["GET", "/api/v1/trends",   "Cluster trend data"],
          ].map(([method, path, desc]) => (
            <div key={path} className="flex items-center gap-3">
              <span className="text-[var(--color-accent)] w-10 shrink-0">{method}</span>
              <span className="text-[var(--color-primary)]">{path}</span>
              <span className="text-[var(--color-muted-foreground)] hidden sm:block">— {desc}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
