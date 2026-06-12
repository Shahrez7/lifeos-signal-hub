export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function buildLinkedInPostPrompt(vars: {
  signal: { title: string; summary: string; category: string; url?: string };
}): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You write LinkedIn posts for an AI infrastructure intelligence account. Style: concise, contrast-driven, systems-oriented. No buzzwords. No "excited to share". No emojis. Start with the sharpest observation, not context-setting.`,
    },
    {
      role: "user",
      content: `Write a LinkedIn post based on this signal:

Title: ${vars.signal.title}
Category: ${vars.signal.category}
Summary: ${vars.signal.summary}

Requirements:
- 100–180 words
- First line is a standalone hook (no lead-in phrases)
- 2–3 short paragraphs
- End with one strategic implication for builders or operators
- Plain text only — no markdown, no hashtags, no emojis`,
    },
  ];
}
