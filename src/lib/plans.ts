// The plans One Digital sells. Prices are in kwacha a month. Limits apply per company and can be
// raised for one company in the admin panel. Change prices here and they change on the website too.
export type PlanId = "free" | "trial" | "starter" | "business" | "enterprise";

export const PLANS: Record<PlanId, { name: string; price: number | null; maxWorkers: number | null; maxUsers: number | null; blurb: string; public: boolean }> = {
  trial: { name: "Free trial", price: 0, maxWorkers: 25, maxUsers: 2, blurb: "Everything, free for 30 days", public: false },
  free: { name: "Free", price: 0, maxWorkers: 5, maxUsers: 1, blurb: "For very small teams", public: false },
  starter: { name: "Starter", price: 299, maxWorkers: 15, maxUsers: 2, blurb: "Shops, salons and small workshops", public: true },
  business: { name: "Business", price: 799, maxWorkers: 60, maxUsers: 5, blurb: "Growing businesses with casual workers", public: true },
  enterprise: { name: "Enterprise", price: null, maxWorkers: null, maxUsers: null, blurb: "Several companies or over 60 workers", public: true },
};

export const TRIAL_DAYS = 30;

/** The company's limits: its own override when set, otherwise its plan's. */
export function limitsFor(b: { plan: string; maxWorkers: number | null; maxUsers: number | null }) {
  const p = PLANS[b.plan as PlanId] ?? PLANS.trial;
  return { maxWorkers: b.maxWorkers ?? p.maxWorkers, maxUsers: b.maxUsers ?? p.maxUsers };
}
