export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const SECTIONS = {
  frontier_signals:      "Frontier Signals — cutting-edge research breakthroughs and model releases",
  infrastructure_shifts: "Infrastructure Shifts — compute, deployment, and platform changes",
  oss_radar:             "Open Source Radar — notable OSS releases, repos, and community moves",
  agent_ecosystem:       "Agent Ecosystem — agentic frameworks, tools, and multi-agent patterns",
  enterprise_moves:      "Enterprise Moves — enterprise adoption, deals, and strategic positioning",
  founder_ops:           "Founder Opportunities — product gaps, emerging niches, and build ideas",
  thesis_update:         "XArchiv Thesis Update — how this week's signals update the macro narrative",
} as const;

export type NewsletterSection = keyof typeof SECTIONS;

export function buildNewsletterSectionPrompt(vars: {
  section: NewsletterSection;
  signals: Array<{ title: string; summary: string; category: string; score: number }>;
  weekIso: string;
}): ChatMessage[] {
  const sectionLabel = SECTIONS[vars.section];
  const signalList = vars.signals
    .map((s, i) => `${i + 1}. [${s.category} | Score ${s.score}] ${s.title}\n   ${s.summary}`)
    .join("\n\n");

  return [
    {
      role: "system",
      content: `You are the editor of XArchiv, a premium AI infrastructure intelligence newsletter read by founders, operators, and investors. Your voice is direct, systems-oriented, and high-signal. No fluff, no hype. Write like a well-connected infrastructure engineer who also thinks in venture terms.`,
    },
    {
      role: "user",
      content: `Write the "${sectionLabel}" section for the ${vars.weekIso} edition.

Use these signals as your source material:

${signalList}

Guidelines:
- 150–250 words
- Lead with the sharpest insight, not a summary
- Use short paragraphs (2–3 sentences max)
- End with one actionable or strategic takeaway
- Markdown formatting only (bold key terms, no headers within the section)
- Do not mention signal scores or internal metadata`,
    },
  ];
}
