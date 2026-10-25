import { remittanceDue } from "./dates";
import { formatK, sum, type Ngwee } from "./money";
import { toCsv } from "./payout";
import { rulesFor } from "./rules";
import type { PayResult } from "./calculate";

export type ReturnRow = {
  name: string;
  nrc?: string | null;
  tpin?: string | null;
  napsaNumber?: string | null;
  nhimaNumber?: string | null;
  result: PayResult;
};

export type StatutorySummary = {
  month: string;
  dueDate: string;
  workers: number;
  gross: Ngwee;
  paye: Ngwee;
  napsaEmployee: Ngwee;
  napsaEmployer: Ngwee;
  nhimaEmployee: Ngwee;
  nhimaEmployer: Ngwee;
  sdl: Ngwee;
  totalToRemit: Ngwee;
};

/** Totals for one tax month across every payment made in it. */
export function statutorySummary(month: string, rows: ReturnRow[]): StatutorySummary {
  const r = rulesFor(`${month}-01`);
  const t = (f: (x: PayResult) => Ngwee) => sum(rows.map((row) => f(row.result)));
  const s = {
    month,
    dueDate: remittanceDue(month, r.remitByDay),
    workers: new Set(rows.map((x) => x.nrc ?? x.name)).size,
    gross: t((x) => x.gross),
    paye: t((x) => x.paye),
    napsaEmployee: t((x) => x.napsaEmployee),
    napsaEmployer: t((x) => x.napsaEmployer),
    nhimaEmployee: t((x) => x.nhimaEmployee),
    nhimaEmployer: t((x) => x.nhimaEmployer),
    sdl: t((x) => x.sdl),
  };
  return {
    ...s,
    totalToRemit: s.paye + s.napsaEmployee + s.napsaEmployer + s.nhimaEmployee + s.nhimaEmployer + s.sdl,
  };
}

const k = (n: Ngwee) => formatK(n, { symbol: false }).replace(/,/g, "");

/** Group several payments to the same worker in a month into one line. */
export function byWorker(rows: ReturnRow[]): ReturnRow[] {
  const map = new Map<string, ReturnRow>();
  for (const row of rows) {
    const key = row.nrc || row.name;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...row, result: { ...row.result } });
      continue;
    }
    const a = prev.result;
    const b = row.result;
    prev.result = {
      ...a,
      gross: a.gross + b.gross,
      taxable: a.taxable + b.taxable,
      paye: a.paye + b.paye,
      napsaBase: a.napsaBase + b.napsaBase,
      napsaEmployee: a.napsaEmployee + b.napsaEmployee,
      napsaEmployer: a.napsaEmployer + b.napsaEmployer,
      nhimaBase: a.nhimaBase + b.nhimaBase,
      nhimaEmployee: a.nhimaEmployee + b.nhimaEmployee,
      nhimaEmployer: a.nhimaEmployer + b.nhimaEmployer,
      sdl: a.sdl + b.sdl,
    };
  }
  return [...map.values()];
}

export function payeReturnCsv(rows: ReturnRow[]): string {
  return toCsv([
    ["TPIN", "NRC", "Employee name", "Gross emoluments", "Taxable emoluments", "PAYE deducted"],
    ...byWorker(rows).map((r) => [r.tpin ?? "", r.nrc ?? "", r.name, k(r.result.gross), k(r.result.taxable), k(r.result.paye)]),
  ]);
}

export function napsaScheduleCsv(rows: ReturnRow[]): string {
  return toCsv([
    ["SSN", "NRC", "Employee name", "Gross wages", "Employee share", "Employer share", "Total"],
    ...byWorker(rows).map((r) => [
      r.napsaNumber ?? "",
      r.nrc ?? "",
      r.name,
      k(r.result.napsaBase),
      k(r.result.napsaEmployee),
      k(r.result.napsaEmployer),
      k(r.result.napsaEmployee + r.result.napsaEmployer),
    ]),
  ]);
}

export function nhimaScheduleCsv(rows: ReturnRow[]): string {
  return toCsv([
    ["NHIMA number", "NRC", "Employee name", "Basic/gross pay", "Employee share", "Employer share", "Total"],
    ...byWorker(rows).map((r) => [
      r.nhimaNumber ?? "",
      r.nrc ?? "",
      r.name,
      k(r.result.nhimaBase),
      k(r.result.nhimaEmployee),
      k(r.result.nhimaEmployer),
      k(r.result.nhimaEmployee + r.result.nhimaEmployer),
    ]),
  ]);
}
