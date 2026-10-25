import { applyRate, type Ngwee } from "./money";
import type { PayeBand } from "./rules";

export type BandSlice = { from: Ngwee; to: Ngwee; rate: number; tax: Ngwee };

/**
 * PAYE on a month's taxable pay, band by band. The total is rounded once,
 * so it can differ from the sum of the rounded slices by a ngwee.
 */
export function payeMonthly(taxable: Ngwee, bands: PayeBand[]): { tax: Ngwee; slices: BandSlice[] } {
  const slices: BandSlice[] = [];
  let lower = 0;
  let raw = 0;
  for (const band of bands) {
    if (taxable <= lower) break;
    const upper = band.upTo === null ? taxable : Math.min(taxable, band.upTo);
    raw += (upper - lower) * band.rate;
    slices.push({ from: lower, to: upper, rate: band.rate, tax: applyRate(upper - lower, band.rate) });
    if (band.upTo === null) break;
    lower = band.upTo;
  }
  return { tax: Math.floor((raw + 5000) / 10000), slices };
}
