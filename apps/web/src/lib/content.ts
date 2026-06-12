import { db } from "@/lib/db/client";
import { contentItems, weeklySignalSelections, signals } from "@/lib/db/schema";
import { eq, desc, and } from "drizzle-orm";

export type ReportSummary = {
  id: string;
  title: string;
  type: string;
  weekIso: string | null;
  publishedAt: Date | null;
};

export async function getPublishedReports(limit = 50): Promise<ReportSummary[]> {
  return db
    .select({
      id:          contentItems.id,
      title:       contentItems.title,
      type:        contentItems.type,
      weekIso:     contentItems.weekIso,
      publishedAt: contentItems.publishedAt,
    })
    .from(contentItems)
    .where(eq(contentItems.status, "published"))
    .orderBy(desc(contentItems.publishedAt))
    .limit(limit);
}

export async function getPublishedReport(id: string) {
  const [row] = await db
    .select({
      id:          contentItems.id,
      title:       contentItems.title,
      type:        contentItems.type,
      status:      contentItems.status,
      bodyMd:      contentItems.bodyMd,
      bodyHtml:    contentItems.bodyHtml,
      weekIso:     contentItems.weekIso,
      publishedAt: contentItems.publishedAt,
    })
    .from(contentItems)
    .where(and(eq(contentItems.id, id), eq(contentItems.status, "published")))
    .limit(1);
  return row ?? null;
}

export async function getReportRelatedSignals(weekIso: string | null) {
  if (!weekIso) return [];
  return db
    .select({ id: signals.id, title: signals.title })
    .from(weeklySignalSelections)
    .innerJoin(signals, eq(weeklySignalSelections.signalId, signals.id))
    .where(eq(weeklySignalSelections.weekIso, weekIso))
    .limit(20);
}

export async function getLatestNewsletter() {
  const [item] = await db
    .select({
      id:          contentItems.id,
      title:       contentItems.title,
      type:        contentItems.type,
      bodyMd:      contentItems.bodyMd,
      bodyHtml:    contentItems.bodyHtml,
      weekIso:     contentItems.weekIso,
      publishedAt: contentItems.publishedAt,
    })
    .from(contentItems)
    .where(and(eq(contentItems.status, "published"), eq(contentItems.type, "newsletter")))
    .orderBy(desc(contentItems.publishedAt))
    .limit(1);
  return item ?? null;
}

export function reportTeaser(bodyMd: string | null, bodyHtml: string | null, maxLen = 600): string {
  const text = bodyMd?.trim() || bodyHtml?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "";
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen)}…`;
}
