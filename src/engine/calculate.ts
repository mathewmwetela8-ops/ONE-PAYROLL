import { applyRate, sum, type BasisPoints, type Ngwee } from "./money";
import { payeMonthly, type BandSlice } from "./paye";
import { rulesFor, ZM_RULES, type RuleSet } from "./rules";

export type EarningLine = {
  code: string;
  label: string;
  amount: Ngwee;
  /** Counts towards PAYE. Default true. */
  taxable?: boolean;
  /** Counts towards NAPSA. Default true. */
  pensionable?: boolean;
  quantity?: number;
  rate?: Ngwee;
};

export type DeductionLine = { code: string; label: string; amount: Ngwee };

/** What a worker has already been paid and had withheld earlier in the same calendar month. */
export type MonthToDate = {
  gross: Ngwee;
  taxable: Ngwee;
  paye: Ngwee;
  napsaBase: Ngwee;
  napsaEmployee: Ngwee;
  napsaEmployer: Ngwee;
};

export const EMPTY_MTD: MonthToDate = {
  gross: 0,
  taxable: 0,
  paye: 0,
  napsaBase: 0,
  napsaEmployee: 0,
  napsaEmployer: 0,
};

export type PayInput = {
  /** Pay date; it picks the rules in force and the tax month. */
  payDate: string;
  earnings: EarningLine[];
  /** After-tax deductions such as advances and loan repayments. */
  deductions?: DeductionLine[];
  exempt?: { paye?: boolean; napsa?: boolean; nhima?: boolean };
  /** NHIMA is on gross by default; some employers use basic pay. */
  nhimaOn?: "gross" | "basic";
  /**
   * Earlier payments in the same month. Casual and weekly workers are taxed
   * on their month-to-date pay, so several small payments come to the same
   * PAYE and NAPSA as one monthly payment would.
   */
  monthToDate?: MonthToDate;
  workersCompRate?: BasisPoints;
};

export type PayResult = {
  rulesId: string;
  earnings: EarningLine[];
  deductions: DeductionLine[];
  gross: Ngwee;
  taxable: Ngwee;
  napsaBase: Ngwee;
  nhimaBase: Ngwee;
  paye: Ngwee;
  payeSlices: BandSlice[];
  napsaEmployee: Ngwee;
  napsaEmployer: Ngwee;
  nhimaEmployee: Ngwee;
  nhimaEmployer: Ngwee;
  sdl: Ngwee;
  workersComp: Ngwee;
  otherDeductions: Ngwee;
  totalDeductions: Ngwee;
  net: Ngwee;
  employerCost: Ngwee;
  monthToDateAfter: MonthToDate;
  warnings: string[];
};

export function calculatePay(input: PayInput, rules: RuleSet[] = ZM_RULES): PayResult {
  const r = rulesFor(input.payDate, rules);
  const mtd = input.monthToDate ?? EMPTY_MTD;
  const deductions = input.deductions ?? [];
  const warnings: string[] = [];

  for (const e of input.earnings) {
    if (!Number.isInteger(e.amount)) throw new Error(`Earning ${e.code} is not whole ngwee`);
  }

  const gross = sum(input.earnings.map((e) => e.amount));
  const taxable = sum(input.earnings.filter((e) => e.taxable !== false).map((e) => e.amount));
  const pensionable = sum(input.earnings.filter((e) => e.pensionable !== false).map((e) => e.amount));
  const nhimaBase =
    input.nhimaOn === "basic" ? sum(input.earnings.filter((e) => e.code === "basic").map((e) => e.amount)) : gross;

  // PAYE: tax on the month so far, less what was already withheld.
  let paye = 0;
  let payeSlices: BandSlice[] = [];
  if (!input.exempt?.paye) {
    const month = payeMonthly(mtd.taxable + taxable, r.paye.monthlyBands);
    payeSlices = month.slices;
    paye = Math.max(0, month.tax - mtd.paye);
  }

  // NAPSA: the monthly ceiling applies across every payment in the month.
  let napsaBase = 0;
  let napsaEmployee = 0;
  let napsaEmployer = 0;
  if (!input.exempt?.napsa) {
    const cappedBefore = Math.min(mtd.napsaBase, r.napsa.monthlyCeiling);
    const cappedAfter = Math.min(mtd.napsaBase + pensionable, r.napsa.monthlyCeiling);
    napsaBase = cappedAfter - cappedBefore;
    napsaEmployee = Math.max(0, applyRate(cappedAfter, r.napsa.employee) - mtd.napsaEmployee);
    napsaEmployer = Math.max(0, applyRate(cappedAfter, r.napsa.employer) - mtd.napsaEmployer);
  }

  const nhimaEmployee = input.exempt?.nhima ? 0 : applyRate(nhimaBase, r.nhima.employee);
  const nhimaEmployer = input.exempt?.nhima ? 0 : applyRate(nhimaBase, r.nhima.employer);
  const sdl = applyRate(gross, r.sdl.employer);
  const workersComp = input.workersCompRate ? applyRate(gross, input.workersCompRate) : 0;

  const otherDeductions = sum(deductions.map((d) => d.amount));
  const statutory = paye + napsaEmployee + nhimaEmployee;
  const totalDeductions = statutory + otherDeductions;
  const net = gross - totalDeductions;
  if (net < 0) warnings.push("Deductions are more than pay: net pay is below zero.");
  else if (gross > 0 && net < Math.round(gross * 0.25) && otherDeductions > 0)
    warnings.push("Take-home pay is under a quarter of gross after advances and loans.");

  return {
    rulesId: r.id,
    earnings: input.earnings,
    deductions,
    gross,
    taxable,
    napsaBase,
    nhimaBase,
    paye,
    payeSlices,
    napsaEmployee,
    napsaEmployer,
    nhimaEmployee,
    nhimaEmployer,
    sdl,
    workersComp,
    otherDeductions,
    totalDeductions,
    net,
    employerCost: gross + napsaEmployer + nhimaEmployer + sdl + workersComp,
    monthToDateAfter: {
      gross: mtd.gross + gross,
      taxable: mtd.taxable + taxable,
      paye: mtd.paye + paye,
      napsaBase: mtd.napsaBase + pensionable,
      napsaEmployee: mtd.napsaEmployee + napsaEmployee,
      napsaEmployer: mtd.napsaEmployer + napsaEmployer,
    },
    warnings,
  };
}
