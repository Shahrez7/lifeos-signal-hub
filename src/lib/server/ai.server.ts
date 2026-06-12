// AI gateway helpers — server only. Points to self-hosted LiteLLM proxy.
function gatewayUrl(): string {
  return (process.env.AI_GATEWAY_URL ?? "http://localhost:4000") + "/v1/chat/completions";
}

function apiKey(): string {
  const k = process.env.LITELLM_API_KEY;
  if (!k) throw new Error("LITELLM_API_KEY is not configured");
  return k;
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export async function chat(opts: {
  model?: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
}): Promise<{ text: string; raw: unknown }> {
  const res = await fetch(gatewayUrl(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.model ?? "gpt-4o-mini",
      messages: opts.messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.max_tokens,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`AI gateway ${res.status}: ${body.slice(0, 400)}`);
  }
  const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = data?.choices?.[0]?.message?.content ?? "";
  return { text, raw: data };
}

export async function chatJson<T>(opts: {
  model?: string;
  messages: ChatMessage[];
  toolName: string;
  toolDescription: string;
  schema: Record<string, unknown>;
  temperature?: number;
}): Promise<T> {
  const res = await fetch(gatewayUrl(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.model ?? "gpt-4o-mini",
      messages: opts.messages,
      temperature: opts.temperature ?? 0.2,
      tools: [{
        type: "function",
        function: {
          name: opts.toolName,
          description: opts.toolDescription,
          parameters: opts.schema,
        },
      }],
      tool_choice: { type: "function", function: { name: opts.toolName } },
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`AI gateway ${res.status}: ${body.slice(0, 400)}`);
  }
  const data = await res.json() as { choices?: Array<{ message?: { tool_calls?: Array<{ function?: { arguments?: string } }> } }> };
  const args = data?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) throw new Error("AI gateway returned no tool call");
  return JSON.parse(args) as T;
}
