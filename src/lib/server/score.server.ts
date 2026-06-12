import { db } from "@/db/client";
import { signals, signalScores, analyses as analysesTable, agentRuns } from "@/db/schema";
import { eq, desc, and, isNull } from "drizzle-orm";
import { chatJson } from "@/lib/server/ai.server";

const SCORE_SCHEMA = {
  type: "object",
  properties: {
    relevance:      { type: "integer", minimum: 0, maximum: 100 },
    novelty:        { type: "integer", minimum: 0, maximum: 100 },
    infrastructure: { type: "integer", minimum: 0, maximum: 100 },
    enterprise:     { type: "integer", minimum: 0, maximum: 100 },
    opportunity:    { type: "integer", minimum: 0, maximum: 100 },
    strategic:      { type: "integer", minimum: 0, maximum: 100 },
    rationale:      { type: "string", maxLength: 400 },
  },
  required: ["relevance", "novelty", "infrastructure", "enterprise", "opportunity", "strategic", "rationale"],
  additionalProperties: false,
};

export async function scoreSignalBatch(limit: number): Promise<{ scored: number; total: number }> {
  const todo = await db
    .select({
      id: signals.id,
      title: signals.title,
      summaryRaw: signals.summaryRaw,
      category: signals.category,
    })
    .from(signals)
    .leftJoin(
      signalScores,
      and(eq(signalScores.signalId, signals.id), eq(signalScores.scorer, "lifeos-v1"))
    )
    .where(isNull(signalScores.signalId))
    .orderBy(desc(signals.ingestedAt))
    .limit(limit);

  if (!todo.length) return { scored: 0, total: 0 };

  let scoredCount = 0;
  for (const s of todo) {
    try {
      const analysisRows = await db
        .select({ dimension: analysesTable.dimension, body: analysesTable.body })
        .from(analysesTable)
        .where(eq(analysesTable.signalId, s.id));

      const analysisContext = analysisRows.length > 0
        ? `\n\nAnalysis:\n${analysisRows.map((a) => `${a.dimension}: ${a.body}`).join("\n")}`
        : "";

      const result = await chatJson<{
        relevance: number; novelty: number;
        infrastructure: number; enterprise: number;
        opportunity: number; strategic: number;
        rationale: string;
      }>({
        model: "gpt-4o-mini",
        toolName: "score_signal",
        toolDescription: "Score an AI research signal across LifeOS dimensions (0–100).",
        schema: SCORE_SCHEMA,
        messages: [
          {
            role: "system",
            content: "You are a LifeOS signal-intelligence scorer. Reward novelty, infrastructure leverage, ecosystem-shifting moves. Penalize hype, restatement, and incremental work.",
          },
          {
            role: "user",
            content: `Title: ${s.title}\nCategory: ${s.category}\nSummary: ${(s.summaryRaw ?? "").slice(0, 1500)}${analysisContext}`,
          },
        ],
      });

      const composite = Math.round(
        result.relevance * 0.2 + result.novelty * 0.2 +
        result.infrastructure * 0.15 + result.enterprise * 0.15 +
        result.opportunity * 0.15 + result.strategic * 0.15
      );

      await db.insert(signalScores).values([
        { signalId: s.id, scorer: "lifeos-v1",      score: composite,             rationale: result.rationale },
        { signalId: s.id, scorer: "relevance",       score: result.relevance },
        { signalId: s.id, scorer: "novelty",         score: result.novelty },
        { signalId: s.id, scorer: "infrastructure",  score: result.infrastructure },
        { signalId: s.id, scorer: "enterprise",      score: result.enterprise },
        { signalId: s.id, scorer: "opportunity",     score: result.opportunity },
        { signalId: s.id, scorer: "strategic",       score: result.strategic },
      ]).onConflictDoNothing();
      scoredCount++;
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      try {
        await db.insert(agentRuns).values({
          workflow: "score",
          step: "score_signal",
          status: "failed",
          input: { signal_id: s.id },
          error: errMsg,
        });
      } catch {
        console.error("[score] failed for signal", s.id, errMsg);
      }
    }
  }

  return { scored: scoredCount, total: todo.length };
}
