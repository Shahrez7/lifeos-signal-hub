/** Client-safe plan labels — no DB imports. */
export type PlanKey = "trial" | "starter" | "pro" | "team" | "enterprise";

export const PLAN_LABELS: Record<PlanKey, string> = {
  trial: "Free Trial",
  starter: "Starter",
  pro: "Pro",
  team: "Team",
  enterprise: "Enterprise",
};
