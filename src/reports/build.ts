// Every report OnePayroll produces, as plain tables. The same table becomes a PDF, a printed page,
// a CSV for Excel or an email attachment. Pure functions: no database, no browser, so the app and the
// test drive share them. Dates arrive already formatted.
import { byWorker, formatK, sum, toCsv, type PayResult, type ReturnRow, type StatutorySummary } from "../engine";

export type ReportColumn = { label: string; money?: boolean };
export type ReportTable = {
  /** Short machine name, used in file names. */
  kind: string;
  title: string;
  business: string;
  businessIds: string[];
  /** One line under the title, e.g. "October 2026 · OCT-2026 · approved". */
  subtitle: string;
  columns: ReportColumn[];
  rows: string[][];
  totals?: string[];
  notes?: string[];
  /** Footer reference, e.g. the pay run reference or the month. */
  reference: string;
};

export type ReportBusiness = { name: string; tpin?: string | null; napsaNo?: string | null; nhimaNo?: string | null };
export type ReportLine = {
  name: string;
  nrc?: string | null;
  department?: string | null;
  paidTo: string;
  account?: string | null;
  result: PayResult;
};
export type ReportRun = { reference: string; kindLabel: string; period: string; payDate: string; status: string };

const k = (n: number) => formatK(n);
const ids = (b: ReportBusiness) =>
  [b.tpin && `TPIN ${b.tpin}`, b.napsaNo && `NAPSA ${b.napsaNo}`, b.nhimaNo && `NHIMA ${b.nhimaNo}`].filter(Boolean) as string[];
const total = (lines: { result: PayResult }[], f: (r: PayResult) => number) => k(sum(lines.map((l) => f(l.result))));

export function payrollRegister(b: ReportBusiness, run: ReportRun, lines: ReportLine[]): ReportTable {
  // A business that uses departments gets its register in department order, like a departmental sheet.
  const depts = lines.some((l) => l.department);
  const rows = depts
    ? [...lines].sort((x, y) => (x.department ?? "\uffff").localeCompare(y.department ?? "\uffff") || x.name.localeCompare(y.name))
    : lines;
  return {
    kind: "payroll-register",
    title: "Payroll register",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${run.kindLabel} · ${run.period} · paid ${run.payDate} · ${run.status}`,
    columns: [
      { label: "Worker" },
      ...(depts ? [{ label: "Department" }] : []),
      { label: "Gross", money: true },
      { label: "PAYE", money: true },
      { label: "NAPSA", money: true },
      { label: "NHIMA", money: true },
      { label: "Other deductions", money: true },
      { label: "Net pay", money: true },
      { label: "Employer cost", money: true },
    ],
    rows: rows.map((l) => [
      l.name,
      ...(depts ? [l.department ?? ""] : []),
      k(l.result.gross),
      k(l.result.paye),
      k(l.result.napsaEmployee),
      k(l.result.nhimaEmployee),
      k(l.result.otherDeductions),
      k(l.result.net),
      k(l.result.employerCost),
    ]),
    totals: [
      `Total (${lines.length})`,
      ...(depts ? [""] : []),
      total(lines, (r) => r.gross),
      total(lines, (r) => r.paye),
      total(lines, (r) => r.napsaEmployee),
      total(lines, (r) => r.nhimaEmployee),
      total(lines, (r) => r.otherDeductions),
      total(lines, (r) => r.net),
      total(lines, (r) => r.employerCost),
    ],
    notes: ["Employer cost is gross pay plus the employer's NAPSA, NHIMA and SDL."],
    reference: run.reference,
  };
}

export function paymentList(b: ReportBusiness, run: ReportRun, lines: ReportLine[]): ReportTable {
  const sorted = [...lines].sort((x, y) => x.paidTo.localeCompare(y.paidTo) || x.name.localeCompare(y.name));
  return {
    kind: "payment-list",
    title: "Payment list",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${run.kindLabel} · ${run.period} · paid ${run.payDate}`,
    columns: [{ label: "Worker" }, { label: "Paid to" }, { label: "Number or account" }, { label: "Amount", money: true }],
    rows: sorted.map((l) => [l.name, l.paidTo, l.account ?? "", k(l.result.net)]),
    totals: [`Total (${lines.length})`, "", "", total(lines, (r) => r.net)],
    reference: run.reference,
  };
}

export function payrollSummary(
  b: ReportBusiness,
  monthLabel: string,
  month: string,
  runs: (ReportRun & { results: PayResult[] })[],
): ReportTable {
  const all = runs.flatMap((r) => r.results.map((result) => ({ result })));
  return {
    kind: "payroll-summary",
    title: "Payroll summary",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${monthLabel} · ${runs.length} pay run${runs.length === 1 ? "" : "s"}`,
    columns: [
      { label: "Pay run" },
      { label: "Type" },
      { label: "Paid on" },
      { label: "People" },
      { label: "Gross", money: true },
      { label: "Deductions", money: true },
      { label: "Net pay", money: true },
      { label: "Employer cost", money: true },
    ],
    rows: runs.map((r) => {
      const lines = r.results.map((result) => ({ result }));
      return [
        `${r.reference} (${r.status})`,
        r.kindLabel,
        r.payDate,
        String(r.results.length),
        total(lines, (x) => x.gross),
        total(lines, (x) => x.totalDeductions),
        total(lines, (x) => x.net),
        total(lines, (x) => x.employerCost),
      ];
    }),
    totals: [
      "Total",
      "",
      "",
      String(all.length),
      total(all, (x) => x.gross),
      total(all, (x) => x.totalDeductions),
      total(all, (x) => x.net),
      total(all, (x) => x.employerCost),
    ],
    notes: runs.some((r) => r.status === "draft") ? ["Draft pay runs can still change until they are approved."] : undefined,
    reference: month,
  };
}

export function payeReturn(b: ReportBusiness, monthLabel: string, month: string, due: string, rows: ReturnRow[]): ReportTable {
  const w = byWorker(rows);
  return {
    kind: "paye-return",
    title: "PAYE return",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${monthLabel} · pay to ZRA by ${due}`,
    columns: [
      { label: "Employee" },
      { label: "TPIN" },
      { label: "NRC" },
      { label: "Gross emoluments", money: true },
      { label: "Taxable", money: true },
      { label: "PAYE deducted", money: true },
    ],
    rows: w.map((r) => [r.name, r.tpin ?? "", r.nrc ?? "", k(r.result.gross), k(r.result.taxable), k(r.result.paye)]),
    totals: [`Total (${w.length})`, "", "", total(w, (x) => x.gross), total(w, (x) => x.taxable), total(w, (x) => x.paye)],
    reference: month,
  };
}

export function napsaReturn(b: ReportBusiness, monthLabel: string, month: string, due: string, rows: ReturnRow[]): ReportTable {
  const w = byWorker(rows);
  return {
    kind: "napsa-return",
    title: "NAPSA return",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${monthLabel} · pay to NAPSA by ${due}`,
    columns: [
      { label: "Employee" },
      { label: "SSN" },
      { label: "NRC" },
      { label: "Wages", money: true },
      { label: "Employee 5%", money: true },
      { label: "Employer 5%", money: true },
      { label: "Total", money: true },
    ],
    rows: w.map((r) => [
      r.name,
      r.napsaNumber ?? "",
      r.nrc ?? "",
      k(r.result.napsaBase),
      k(r.result.napsaEmployee),
      k(r.result.napsaEmployer),
      k(r.result.napsaEmployee + r.result.napsaEmployer),
    ]),
    totals: [
      `Total (${w.length})`,
      "",
      "",
      total(w, (x) => x.napsaBase),
      total(w, (x) => x.napsaEmployee),
      total(w, (x) => x.napsaEmployer),
      total(w, (x) => x.napsaEmployee + x.napsaEmployer),
    ],
    reference: month,
  };
}

export function nhimaReturn(b: ReportBusiness, monthLabel: string, month: string, due: string, rows: ReturnRow[]): ReportTable {
  const w = byWorker(rows);
  return {
    kind: "nhima-return",
    title: "NHIMA return",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${monthLabel} · pay to NHIMA by ${due}`,
    columns: [
      { label: "Employee" },
      { label: "NHIMA no." },
      { label: "NRC" },
      { label: "Pay", money: true },
      { label: "Employee 1%", money: true },
      { label: "Employer 1%", money: true },
      { label: "Total", money: true },
    ],
    rows: w.map((r) => [
      r.name,
      r.nhimaNumber ?? "",
      r.nrc ?? "",
      k(r.result.nhimaBase),
      k(r.result.nhimaEmployee),
      k(r.result.nhimaEmployer),
      k(r.result.nhimaEmployee + r.result.nhimaEmployer),
    ]),
    totals: [
      `Total (${w.length})`,
      "",
      "",
      total(w, (x) => x.nhimaBase),
      total(w, (x) => x.nhimaEmployee),
      total(w, (x) => x.nhimaEmployer),
      total(w, (x) => x.nhimaEmployee + x.nhimaEmployer),
    ],
    reference: month,
  };
}

export function whatIsDue(b: ReportBusiness, monthLabel: string, due: string, s: StatutorySummary): ReportTable {
  return {
    kind: "whats-due",
    title: "What is due",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${monthLabel} · ${s.workers} worker${s.workers === 1 ? "" : "s"} · due by ${due}`,
    columns: [
      { label: "Pay to" },
      { label: "What" },
      { label: "Worker share", money: true },
      { label: "Your share", money: true },
      { label: "Total", money: true },
    ],
    rows: [
      ["ZRA", "PAYE", k(s.paye), k(0), k(s.paye)],
      ["NAPSA", "Pension, 5% + 5%", k(s.napsaEmployee), k(s.napsaEmployer), k(s.napsaEmployee + s.napsaEmployer)],
      ["NHIMA", "Health insurance, 1% + 1%", k(s.nhimaEmployee), k(s.nhimaEmployer), k(s.nhimaEmployee + s.nhimaEmployer)],
      ["ZRA", "Skills Development Levy, 0.5%", k(0), k(s.sdl), k(s.sdl)],
    ],
    totals: ["Total", "", k(s.paye + s.napsaEmployee + s.nhimaEmployee), k(s.napsaEmployer + s.nhimaEmployer + s.sdl), k(s.totalToRemit)],
    notes: [`Gross pay for the month: ${k(s.gross)}.`, "Worker shares were taken from pay. Your shares are on top of pay."],
    reference: s.month,
  };
}

/** A CSV that opens in Excel: money as plain numbers, no K or thousands commas. */
export function reportCsv(t: ReportTable): string {
  const plain = (v: string, money?: boolean) => (money ? v.replace(/K|,/g, "") : v);
  const lines = [t.columns.map((c) => c.label), ...t.rows.map((r) => r.map((v, i) => plain(v, t.columns[i]?.money)))];
  if (t.totals) lines.push(t.totals.map((v, i) => plain(v, t.columns[i]?.money)));
  return "\uFEFF" + toCsv(lines);
}

export function reportFileName(t: ReportTable, ext: "pdf" | "csv") {
  const ref = t.reference
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${t.kind}-${ref}.${ext}`;
}
