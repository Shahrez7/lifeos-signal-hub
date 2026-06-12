import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { db } from "@/db/client";
import { weeklySignalSelections, systemConfig, signals, signalScores, sources } from "@/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/middleware";

const WORKER_URL = process.env.SYNTHESIS_WORKER_URL ?? "http://localhost:8001";

function currentWeekIso(): string {
  // ISO 8601 week: YYYY-Www
  const now  = new Date();
  const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const day  = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export const getWeeklySelectionStatus = createServerFn({ method: "GET" }).handler(async () => {
  const weekIso = currentWeekIso();
  const rows = await db.execute(sql`
    SELECT
      COUNT(*)::int                                                         AS total,
      COUNT(CASE WHEN 'newsletter' = ANY(selected_for) THEN 1 END)::int   AS newsletter,
      COUNT(CASE WHEN 'posts'      = ANY(selected_for) THEN 1 END)::int   AS posts,
      COUNT(CASE WHEN 'research'   = ANY(selected_for) THEN 1 END)::int   AS research
    FROM weekly_signal_selections
    WHERE week_iso = ${weekIso}
  `);
  const r = (rows as any[])[0] ?? {};
  return {
    weekIso,
    total:      Number(r.total     ?? 0),
    newsletter: Number(r.newsletter ?? 0),
    posts:      Number(r.posts      ?? 0),
    research:   Number(r.research   ?? 0),
  };
});

export const getWeeklySelectionIds = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) =>
    z.object({ weekIso: z.string().optional() }).parse(i ?? {})
  )
  .handler(async ({ data }) => {
    const weekIso = data.weekIso ?? currentWeekIso();
    const rows = await db
      .select({ signalId: weeklySignalSelections.signalId, globalRank: weeklySignalSelections.globalRank })
      .from(weeklySignalSelections)
      .where(eq(weeklySignalSelections.weekIso, weekIso))
      .orderBy(weeklySignalSelections.globalRank);
    return rows.map((r) => ({ id: r.signalId, rank: r.globalRank }));
  });

export const runWeeklySelection = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({ weekIso: z.string().optional(), force: z.boolean().optional() }).parse(i ?? {})
  )
  .handler(async ({ data }) => {
    const resp = await fetch(`${WORKER_URL}/select`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ week_iso: data.weekIso, force: data.force ?? false }),
    });
    if (!resp.ok) throw new Error(`Selection failed: ${await resp.text()}`);
    return resp.json() as Promise<{ week_iso: string; selected: number; status: string }>;
  });

export const addToWeeklySet = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({ signalId: z.string().uuid(), weekIso: z.string().optional() }).parse(i)
  )
  .handler(async ({ data }) => {
    const weekIso = data.weekIso ?? currentWeekIso();
    const existing = await db
      .select({ globalRank: weeklySignalSelections.globalRank })
      .from(weeklySignalSelections)
      .where(eq(weeklySignalSelections.weekIso, weekIso))
      .orderBy(desc(weeklySignalSelections.globalRank))
      .limit(1);
    const nextRank = (existing[0]?.globalRank ?? 0) + 1;
    await db.insert(weeklySignalSelections).values({
      weekIso,
      signalId:      data.signalId,
      globalRank:    nextRank,
      categoryRank:  0,
      selectedFor:   ["newsletter", "posts"],
      diversityGroup: null,
    }).onConflictDoNothing();
    return { added: true, weekIso, signalId: data.signalId };
  });

export const removeFromWeeklySet = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({ signalId: z.string().uuid(), weekIso: z.string().optional() }).parse(i)
  )
  .handler(async ({ data }) => {
    const weekIso = data.weekIso ?? currentWeekIso();
    await db.delete(weeklySignalSelections).where(
      and(
        eq(weeklySignalSelections.weekIso, weekIso),
        eq(weeklySignalSelections.signalId, data.signalId),
      )
    );
    return { removed: true, weekIso, signalId: data.signalId };
  });

export const getPersona = createServerFn({ method: "GET" }).handler(async () => {
  const [row] = await db
    .select({ value: systemConfig.value })
    .from(systemConfig)
    .where(eq(systemConfig.key, "operator_persona"))
    .limit(1);
  return row?.value ?? "founder";
});

export const setPersona = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) =>
    z.object({
      persona: z.enum(["founder", "investor", "agency", "enterprise", "developer", "researcher"]),
    }).parse(i)
  )
  .handler(async ({ data }) => {
    await db
      .insert(systemConfig)
      .values({ key: "operator_persona", value: data.persona })
      .onConflictDoUpdate({ target: systemConfig.key, set: { value: data.persona, updatedAt: new Date() } });
    return { persona: data.persona };
  });

export const getAutonomousMode = createServerFn({ method: "GET" }).handler(async () => {
  const [row] = await db
    .select({ value: systemConfig.value })
    .from(systemConfig)
    .where(eq(systemConfig.key, "autonomous_mode"))
    .limit(1);
  return row?.value === "true";
});

export const setAutonomousMode = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((i: unknown) => z.object({ enabled: z.boolean() }).parse(i))
  .handler(async ({ data }) => {
    await db
      .insert(systemConfig)
      .values({ key: "autonomous_mode", value: String(data.enabled) })
      .onConflictDoUpdate({ target: systemConfig.key, set: { value: String(data.enabled), updatedAt: new Date() } });
    return { enabled: data.enabled };
  });
