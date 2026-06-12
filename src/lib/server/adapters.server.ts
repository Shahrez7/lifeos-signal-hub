import type { RawSignal, SignalCategory, SourceKind } from "@/lib/contracts/signals";
import { cleanSignalText } from "@/lib/server/text.server";

function inferCategory(text: string): SignalCategory {
  const t = text.toLowerCase();
  if (/(agent|autogen|crewai|langgraph|tool[- ]use|browser[- ]use)/.test(t)) return "Agents";
  if (/(vllm|inference|serving|gpu|cluster|kv cache|throughput|tensorrt|cuda)/.test(t)) return "Infrastructure";
  if (/(enterprise|databricks|snowflake|salesforce|adoption|deployment|production)/.test(t)) return "Enterprise";
  if (/(open[- ]source|apache|mit licens|github|repo)/.test(t)) return "OSS";
  if (/(llm|gpt|claude|gemini|mistral|llama|moe|transformer|attention)/.test(t)) return "LLMs";
  return "Uncategorized";
}

// ========= arXiv =========
export async function fetchArxiv(): Promise<RawSignal[]> {
  const url = "http://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.LG+OR+cat:cs.CL&sortBy=submittedDate&sortOrder=descending&max_results=30";
  const res = await fetch(url, { headers: { "User-Agent": "LifeOS-Archive/1.0" } });
  if (!res.ok) throw new Error(`arXiv ${res.status}`);
  const xml = await res.text();
  const entries = xml.split("<entry>").slice(1);
  return entries.map((e) => {
    const get = (tag: string) => {
      const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
      return m ? cleanSignalText(m[1], 0) : "";
    };
    const id = get("id");
    const title = cleanSignalText(get("title"), 500);
    const summary = cleanSignalText(get("summary"), 1000);
    const published = get("published");
    return {
      external_id: id,
      title,
      url: id,
      summary,
      published_at: published || undefined,
      category: inferCategory(`${title} ${summary}`),
      raw: { source: "arxiv" },
    } as RawSignal;
  }).filter(s => s.title);
}

// ========= GitHub =========
// GitHub Search API does not support OR between topic qualifiers — fetch each topic separately.
export async function fetchGithub(): Promise<RawSignal[]> {
  const since = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
  const topics = ["llm", "agents", "ai-infrastructure"];
  const seen = new Set<string>();
  const results: RawSignal[] = [];

  for (const topic of topics) {
    const url = `https://api.github.com/search/repositories?q=topic:${topic}+pushed:>${since}&sort=stars&order=desc&per_page=10`;
    const res = await fetch(url, {
      headers: { "User-Agent": "LifeOS-Archive/1.0", Accept: "application/vnd.github+json" },
    });
    if (!res.ok) continue;
    const data = await res.json();
    for (const r of (data.items ?? [])) {
      const id = String(r.id);
      if (seen.has(id)) continue;
      seen.add(id);
      results.push({
        external_id: id,
        title: `${r.full_name} — ${r.description ?? ""}`.slice(0, 500),
        url: r.html_url,
        summary: `${r.description ?? ""} · ⭐ ${r.stargazers_count} · ${r.language ?? "n/a"}`,
        published_at: r.created_at,
        category: inferCategory(`${r.full_name} ${r.description ?? ""} ${(r.topics ?? []).join(" ")}`),
        raw: { stars: r.stargazers_count, language: r.language, topics: r.topics },
      } as RawSignal);
    }
  }
  return results;
}

// ========= HackerNews =========
export async function fetchHackerNews(): Promise<RawSignal[]> {
  const ids: number[] = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json").then(r => r.json());
  const top = ids.slice(0, 30);
  const items = await Promise.all(top.map(id =>
    fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then(r => r.json()).catch(() => null)
  ));
  return items
    .filter((i: any) => i && i.title && /(\bAI\b|LLM|agent|GPT|Claude|Gemini|model|inference|open[- ]source|gpu)/i.test(i.title))
    .map((i: any) => ({
      external_id: String(i.id),
      title: i.title,
      url: i.url ?? `https://news.ycombinator.com/item?id=${i.id}`,
      summary: `${i.score ?? 0} points · ${i.descendants ?? 0} comments`,
      published_at: i.time ? new Date(i.time * 1000).toISOString() : undefined,
      category: inferCategory(i.title),
      raw: { score: i.score, by: i.by },
    })) as RawSignal[];
}

// ========= Generic RSS =========
export async function fetchRss(url: string): Promise<RawSignal[]> {
  const res = await fetch(url, { headers: { "User-Agent": "LifeOS-Archive/1.0" } });
  if (!res.ok) throw new Error(`RSS ${res.status} ${url}`);
  const xml = await res.text();
  const itemRegex = /<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/g;
  const items = xml.match(itemRegex) ?? [];
  const get = (s: string, tag: string) => {
    const m = s.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
    return m ? cleanSignalText(m[1].replace(/<!\[CDATA\[|\]\]>/g, ""), 0) : "";
  };
  return items.slice(0, 30).map(s => {
    const title = cleanSignalText(get(s, "title"), 500);
    const link = get(s, "link") || (s.match(/<link[^>]*href="([^"]+)"/)?.[1] ?? "");
    const desc = get(s, "description") || get(s, "summary") || get(s, "content");
    const date = get(s, "pubDate") || get(s, "published") || get(s, "updated");
    return {
      external_id: link || title,
      title,
      url: link,
      summary: cleanSignalText(desc, 1000),
      published_at: date ? new Date(date).toISOString() : undefined,
      category: inferCategory(`${title} ${desc}`),
      raw: { source_url: url },
    } as RawSignal;
  }).filter(s => s.title);
}

// ========= OpenAlex =========
export async function fetchOpenAlex(): Promise<RawSignal[]> {
  // Concept C154945302 = Artificial Intelligence
  const url = "https://api.openalex.org/works?filter=concepts.id:C154945302,open_access.is_oa:true&sort=publication_date:desc&per_page=25&select=id,title,abstract_inverted_index,publication_date,primary_location,concepts";
  const res = await fetch(url, { headers: { "User-Agent": "LifeOS-Archive/1.0 (mailto:admin@lifeos.local)" } });
  if (!res.ok) throw new Error(`OpenAlex ${res.status}`);
  const data = await res.json() as { results?: any[] };
  return (data.results ?? []).map((w: any) => {
    const abstract = invertedIndexToText(w.abstract_inverted_index);
    const landingUrl = w.primary_location?.landing_page_url ?? w.id;
    return {
      external_id: w.id,
      title: w.title ?? "",
      url: landingUrl,
      summary: abstract.slice(0, 1000),
      published_at: w.publication_date ? new Date(w.publication_date).toISOString() : undefined,
      category: inferCategory(`${w.title ?? ""} ${abstract}`),
      raw: { source: "openalex", concepts: (w.concepts ?? []).map((c: any) => c.display_name) },
    } as RawSignal;
  }).filter(s => s.title);
}

function invertedIndexToText(index: Record<string, number[]> | null): string {
  if (!index) return "";
  const words: [string, number][] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const pos of positions) words.push([word, pos]);
  }
  words.sort((a, b) => a[1] - b[1]);
  return words.map(([w]) => w).join(" ");
}

export async function fetchBySource(kind: SourceKind, url: string): Promise<RawSignal[]> {
  switch (kind) {
    case "arxiv":      return fetchArxiv();
    case "github":     return fetchGithub();
    case "hackernews": return fetchHackerNews();
    case "rss":        return fetchRss(url);
    case "openalex":   return fetchOpenAlex();
  }
}
