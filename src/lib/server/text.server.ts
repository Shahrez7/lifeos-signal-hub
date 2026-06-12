/** Plain text for signal summaries (RSS/HTML feeds often ship markup or entities). */
export function cleanSignalText(input: string | null | undefined, maxLen = 1000): string {
  if (!input) return "";
  let s = input;
  // Decode common entities (sometimes double-encoded from RSS)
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
  return maxLen > 0 ? s.slice(0, maxLen) : s;
}
