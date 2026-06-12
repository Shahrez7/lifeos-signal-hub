/** Account-level free trial (not Lemon Squeezy subscription trial). */
export const TRIAL_DAYS = 3;

export function trialEndsAtFromNow(from = Date.now()): Date {
  return new Date(from + TRIAL_DAYS * 24 * 60 * 60 * 1000);
}

export function trialDaysRemaining(trialEndsAt: Date | null | undefined): number | null {
  if (!trialEndsAt) return null;
  return Math.max(0, Math.ceil((trialEndsAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
}
