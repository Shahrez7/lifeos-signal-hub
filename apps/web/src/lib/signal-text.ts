/** Plain text for signal summaries shown in the product UI. */
export function cleanSignalText(input: string | null | undefined, maxLen = 500): string | null {
  if (!input) return null;
  let s = input;
  for (let i = 0; i < 2; i++) {
    s = s
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&apos;/gi, "'")
      .replace(/&nbsp;/gi, " ");
  }
  s = s.replace(/<[^>]+>/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  if (!s) return null;
  return maxLen > 0 ? s.slice(0, maxLen) : s;
}
