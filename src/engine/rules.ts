import type { BasisPoints, Ngwee } from "./money";

// Statutory rules are data, keyed by the date they take effect, so a budget
// change is a new entry here rather than new code.

export type PayeBand = { upTo: Ngwee | null; rate: BasisPoints };

export type RuleSet = {
  id: string;
  effectiveFrom: string; // ISO date, inclusive
  source: string;
  paye: { monthlyBands: PayeBand[] };
  napsa: { employee: BasisPoints; employer: BasisPoints; monthlyCeiling: Ngwee };
  nhima: { employee: BasisPoints; employer: BasisPoints };
  sdl: { employer: BasisPoints };
  /** Day of the following month by which PAYE, NAPSA, NHIMA and SDL are due. */
  remitByDay: number;
  /** Casual engagement length (days) after which the worker should be reviewed. */
  casualReviewAfterDays: number;
};

export const ZM_RULES: RuleSet[] = [
  {
    id: "zm-2026",
    effectiveFrom: "2026-01-01",
    source: "2026 rates as provided by Mathew Mwetela; pending accountant sign-off",
    paye: {
      monthlyBands: [
        { upTo: 510000, rate: 0 },
        { upTo: 710000, rate: 2000 },
        { upTo: 920000, rate: 3000 },
        { upTo: null, rate: 3700 },
      ],
    },
    napsa: { employee: 500, employer: 500, monthlyCeiling: 3723600 },
    nhima: { employee: 100, employer: 100 },
    sdl: { employer: 50 },
    remitByDay: 10,
    casualReviewAfterDays: 180,
  },
];

export function rulesFor(date: string, rules: RuleSet[] = ZM_RULES): RuleSet {
  const applicable = rules
    .filter((r) => r.effectiveFrom <= date)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  if (!applicable.length) throw new Error(`No statutory rules in force on ${date}`);
  return applicable[0];
}
