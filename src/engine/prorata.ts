import { daysBetween, workingDaysBetween } from "./dates";
import { mulDiv, type Ngwee } from "./money";

export type ProRataBasis = "calendar" | "working";

/**
 * Monthly pay for someone who joined or left part-way through the period.
 * Returns the full amount when they were employed for the whole period.
 */
export function proRate(
  monthly: Ngwee,
  period: { start: string; end: string },
  employment: { start?: string | null; end?: string | null },
  basis: ProRataBasis = "calendar",
): { amount: Ngwee; daysPaid: number; daysInPeriod: number } {
  const from = employment.start && employment.start > period.start ? employment.start : period.start;
  const to = employment.end && employment.end < period.end ? employment.end : period.end;
  const count = basis === "working" ? workingDaysBetween : daysBetween;
  const daysInPeriod = count(period.start, period.end);
  if (from > to) return { amount: 0, daysPaid: 0, daysInPeriod };
  const daysPaid = count(from, to);
  if (daysPaid >= daysInPeriod) return { amount: monthly, daysPaid, daysInPeriod };
  return { amount: mulDiv(monthly, daysPaid, daysInPeriod), daysPaid, daysInPeriod };
}
