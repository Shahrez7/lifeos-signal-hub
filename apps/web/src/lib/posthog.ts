import { PostHog } from "posthog-node";

let _ph: PostHog | undefined;

export function getPostHog(): PostHog | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return null;
  if (!_ph) {
    _ph = new PostHog(key, {
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
      flushAt: 20,
      flushInterval: 10_000,
    });
  }
  return _ph;
}

export function track(userId: string, event: string, properties?: Record<string, unknown>) {
  const ph = getPostHog();
  ph?.capture({ distinctId: userId, event, properties });
}

export function trackAnon(anonId: string, event: string, properties?: Record<string, unknown>) {
  const ph = getPostHog();
  ph?.capture({ distinctId: anonId, event, properties });
}
