export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function buildResearchArticlePrompt(vars: {
  topic: string;
  signals: Array<{ title: string; summary: string; category: string }>;
  analyses?: Array<{ dimension: string; body: string }>;
}): ChatMessage[] {
  const signalList = vars.signals
    .map((s, i) => `${i + 1}. [${s.category}] ${s.title}\n   ${s.summary}`)
    .join("\n\n");

  const analysisContext = vars.analyses?.length
    ? `\n\nDimension analyses:\n${vars.analyses.map((a) => `[${a.dimension}] ${a.body}`).join("\n")}`
    : "";

  return [
    {
      role: "system",
      content: `You are a senior analyst at an AI infrastructure research firm. You write deep research briefs that synthesize signals into actionable intelligence for sophisticated operators, founders, and investors.`,
    },
    {
      role: "user",
      content: `Write a research article on: "${vars.topic}"

Signals:
${signalList}${analysisContext}

Required structure:
## Executive Summary (150 words)
## Ecosystem Map (who is building what, with what stack)
## Trend Synthesis (where the trajectories converge)
## Strategic Positioning (what moats are forming, what's commoditizing)
## Risks and Blind Spots
## Founder/Operator Opportunities (specific, actionable)
## Thesis Implications

Total: 2500–4000 words. Markdown. Dense and precise — this is not a blog post.`,
    },
  ];
}
