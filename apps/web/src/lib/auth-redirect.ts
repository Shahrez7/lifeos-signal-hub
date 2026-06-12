/** Only allow same-origin relative redirects (open-redirect safe). */
export function safeCallbackUrl(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== "string") return fallback;
  const path = raw.trim();
  if (!path.startsWith("/") || path.startsWith("//")) return fallback;
  if (path.startsWith("/sign-in") || path.startsWith("/sign-up")) return fallback;
  return path;
}
