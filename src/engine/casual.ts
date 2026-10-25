import { daysBetween } from "./dates";
import { mulDiv, type Ngwee } from "./money";
import type { EarningLine } from "./calculate";

/** One row of the daily register: a worker on a day. */
export type RegisterEntry = {
  date: string;
  present: boolean;
  /** Half days count as 0.5. Default 1 when present. */
  days?: number;
  /** Piece-rate output, keyed by unit code (crates, bags, tasks...). */
  units?: Record<string, number>;
  overtimeHours?: number;
};

export type CasualRates = {
  dailyRate?: Ngwee;
  pieceRates?: Record<string, { label: string; rate: Ngwee }>;
  overtimeHourly?: Ngwee;
};

/** Turn register entries for a pay period into earning lines. */
export function casualEarnings(entries: RegisterEntry[], rates: CasualRates): EarningLine[] {
  const lines: EarningLine[] = [];
  const days = entries.filter((e) => e.present).reduce((a, e) => a + (e.days ?? 1), 0);
  if (days > 0 && rates.dailyRate) {
    lines.push({
      code: "daily",
      label: `${days} day${days === 1 ? "" : "s"} worked`,
      quantity: days,
      rate: rates.dailyRate,
      amount: mulDiv(rates.dailyRate, Math.round(days * 100), 100),
    });
  }
  for (const [code, piece] of Object.entries(rates.pieceRates ?? {})) {
    const qty = entries.reduce((a, e) => a + (e.units?.[code] ?? 0), 0);
    if (qty > 0)
      lines.push({
        code: `piece:${code}`,
        label: `${qty} ${piece.label}`,
        quantity: qty,
        rate: piece.rate,
        amount: mulDiv(piece.rate, Math.round(qty * 100), 100),
      });
  }
  const ot = entries.reduce((a, e) => a + (e.overtimeHours ?? 0), 0);
  if (ot > 0 && rates.overtimeHourly)
    lines.push({
      code: "overtime",
      label: `${ot} overtime hour${ot === 1 ? "" : "s"}`,
      quantity: ot,
      rate: rates.overtimeHourly,
      amount: mulDiv(rates.overtimeHourly, Math.round(ot * 100), 100),
    });
  return lines;
}

/**
 * Flags a casual worker who has been engaged long enough that the
 * engagement should be reviewed (the limit is set in the rules).
 */
export function casualTenureAlert(
  firstDay: string,
  asOf: string,
  reviewAfterDays: number,
): { level: "ok" | "near" | "over"; days: number } {
  const days = daysBetween(firstDay, asOf);
  if (days >= reviewAfterDays) return { level: "over", days };
  if (days >= Math.floor(reviewAfterDays * 0.8)) return { level: "near", days };
  return { level: "ok", days };
}
