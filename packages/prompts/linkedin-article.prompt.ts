export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function buildLinkedInArticlePrompt(vars: {
  topic: string;
  signals: Array<{ title: string; summary: string; category: string }>;
}): ChatMessage[] {
  const signalList = vars.signals
    .map((s, i) => `${i + 1}. [${s.category}] ${s.title}\n   ${s.summary}`)
    .join("\n\n");

  return [
    {
      role: "system",
      content: `You write long-form LinkedIn articles for an AI infrastructure intelligence publication. Your style combines technical depth with strategic insight. Articles read like memos from a well-connected operator — not blog posts.`,
    },
    {
      role: "user",
      content: `Write a LinkedIn article on: "${vars.topic}"

Source signals:

${signalList}

Structure:
1. Opening hook (2–3 sentences, no preamble)
2. What's actually happening (200–300 words, factual synthesis)
3. Why it matters structurally (200–300 words, systems-level analysis)
4. What builders and operators should do (150–200 words, concrete)
5. Closing provocation (2–3 sentences)

Total: 800–1200 words. Markdown formatting. No headers numbered. Use ## for section headings.`,
    },
  ];
}
