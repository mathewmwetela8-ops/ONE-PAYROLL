// The management report: one pack for a month that puts every report together behind a page of
// headline figures. Pure, like the single reports, so the app and the test drive share it.
import { formatK, statutorySummary, sum, type PayResult, type ReturnRow } from "../engine";
import {
  napsaReturn,
  nhimaReturn,
  payeReturn,
  paymentList,
  payrollRegister,
  payrollSummary,
  whatIsDue,
  type ReportBusiness,
  type ReportLine,
  type ReportRun,
  type ReportTable,
} from "./build";

export type PackLine = ReportLine & { type: "permanent" | "contract" | "casual" };
export type PackRun = { run: ReportRun; lines: PackLine[] };
export type Highlight = { label: string; value: string; note?: string };

export type ManagementPack = {
  title: string;
  business: string;
  businessIds: string[];
  monthLabel: string;
  /** Used in the file name, e.g. 2026-10. */
  reference: string;
  highlights: Highlight[];
  /** Short findings worth a manager's attention, in plain words. */
  points: string[];
  sections: ReportTable[];
};

const k = (n: number) => formatK(n);
const total = (lines: { result: PayResult }[], f: (r: PayResult) => number) => sum(lines.map((l) => f(l.result)));
const ids = (b: ReportBusiness) =>
  [b.tpin && `TPIN ${b.tpin}`, b.napsaNo && `NAPSA ${b.napsaNo}`, b.nhimaNo && `NHIMA ${b.nhimaNo}`].filter(Boolean) as string[];
const change = (now: number, before: number) => {
  if (!before) return undefined;
  const pct = ((now - before) / before) * 100;
  return Math.abs(pct) < 0.05 ? "Same as last month" : `${pct > 0 ? "Up" : "Down"} ${Math.abs(pct).toFixed(1)}% on last month`;
};

/** Pay and cost per department (or one line per worker type when no departments are set). */
export function departmentSummary(b: ReportBusiness, monthLabel: string, month: string, lines: PackLine[]): ReportTable {
  const byDept = lines.some((l) => l.department);
  const typeLabel = { permanent: "Permanent staff", contract: "Contract staff", casual: "Casual workers" };
  const groups = new Map<string, PackLine[]>();
  for (const l of lines) {
    const g = byDept ? (l.department ?? "No department") : typeLabel[l.type];
    groups.set(g, [...(groups.get(g) ?? []), l]);
  }
  const people = (ls: PackLine[]) => String(new Set(ls.map((l) => l.nrc ?? l.name)).size);
  const all = sum(lines.map((l) => l.result.employerCost));
  const row = (name: string, ls: PackLine[]) => [
    name,
    people(ls),
    k(total(ls, (r) => r.gross)),
    k(total(ls, (r) => r.paye + r.napsaEmployee + r.nhimaEmployee)),
    k(total(ls, (r) => r.net)),
    k(total(ls, (r) => r.employerCost)),
    all ? `${((total(ls, (r) => r.employerCost) / all) * 100).toFixed(1)}%` : "",
  ];
  return {
    kind: "department-summary",
    title: byDept ? "Cost by department" : "Cost by type of worker",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${monthLabel} · every pay run in the month`,
    columns: [
      { label: byDept ? "Department" : "Workers" },
      { label: "People" },
      { label: "Gross", money: true },
      { label: "Tax and contributions", money: true },
      { label: "Net pay", money: true },
      { label: "Employer cost", money: true },
      { label: "Share of cost", money: true },
    ],
    rows: [...groups].sort((x, y) => total(y[1], (r) => r.employerCost) - total(x[1], (r) => r.employerCost)).map(([n, ls]) => row(n, ls)),
    totals: row("Total", lines).map((v, i) => (i === 6 ? "100%" : v)),
    notes: ["Tax and contributions are the worker's PAYE, NAPSA and NHIMA. Employer cost adds your NAPSA, NHIMA and SDL to gross pay."],
    reference: month,
  };
}

/** How the month's pay goes out: bank, each mobile money network, or cash. */
export function payoutSummary(b: ReportBusiness, monthLabel: string, month: string, lines: PackLine[]): ReportTable {
  const groups = new Map<string, PackLine[]>();
  for (const l of lines) groups.set(l.paidTo, [...(groups.get(l.paidTo) ?? []), l]);
  const missing = lines.filter((l) => l.paidTo === "Bank" && !/\d/.test(l.account ?? "")).length;
  return {
    kind: "payout-summary",
    title: "How pay goes out",
    business: b.name,
    businessIds: ids(b),
    subtitle: `${monthLabel} · net pay by payment route`,
    columns: [{ label: "Paid by" }, { label: "Payments" }, { label: "Net pay", money: true }],
    rows: [...groups].map(([n, ls]) => [n, String(ls.length), k(total(ls, (r) => r.net))]),
    totals: ["Total", String(lines.length), k(total(lines, (r) => r.net))],
    notes: missing ? [`${missing} bank payment${missing === 1 ? " has" : "s have"} no account number yet.`] : undefined,
    reference: month,
  };
}

const withNote = (t: ReportTable, note?: string): ReportTable => (note ? { ...t, notes: [...(t.notes ?? []), note] } : t);

export function managementPack(o: {
  business: ReportBusiness;
  month: string;
  monthLabel: string;
  due: string;
  runs: PackRun[];
  returnRows: ReturnRow[];
  previous?: { monthLabel: string; gross: number; employerCost: number; people: number };
}): ManagementPack {
  const { business: b, month, monthLabel, due, runs } = o;
  const lines = runs.flatMap((r) => r.lines);
  // Headline figures and what is due count every run in the month, drafts included, so a manager
  // sees the month before approval. The returns themselves list approved pay only.
  const s = statutorySummary(month, lines);
  const people = new Set(lines.map((l) => l.nrc ?? l.name)).size;
  const gross = total(lines, (r) => r.gross);
  const cost = total(lines, (r) => r.employerCost);
  const casuals = new Set(lines.filter((l) => l.type === "casual").map((l) => l.nrc ?? l.name)).size;
  const drafts = runs.filter((r) => r.run.status === "draft");
  // Comparisons only make sense once the month has pay in it.
  const p = runs.length ? o.previous : undefined;

  const points: string[] = [];
  if (!runs.length) points.push(`No payroll has been run for ${monthLabel} yet.`);
  if (drafts.length)
    points.push(
      `${drafts.map((r) => r.run.reference).join(", ")} ${drafts.length === 1 ? "is" : "are"} still a draft. Figures can change until approved.`,
    );
  if (s.totalToRemit) points.push(`${k(s.totalToRemit)} to pay ZRA, NAPSA and NHIMA by ${due}.`);
  if (p && p.employerCost) points.push(`Total cost ${k(cost)}, against ${k(p.employerCost)} in ${p.monthLabel}.`);
  const noAccount = lines.filter((l) => l.paidTo === "Bank" && !/\d/.test(l.account ?? "")).length;
  if (noAccount) points.push(`${noAccount} worker${noAccount === 1 ? " is" : "s are"} paid by bank with no account number on file.`);
  if (casuals) points.push(`${casuals} casual worker${casuals === 1 ? "" : "s"} paid this month.`);

  const sections: ReportTable[] = [
    departmentSummary(b, monthLabel, month, lines),
    payrollSummary(
      b,
      monthLabel,
      month,
      runs.map((r) => ({ ...r.run, results: r.lines.map((l) => l.result) })),
    ),
    withNote(whatIsDue(b, monthLabel, due, s), drafts.length ? "Includes draft pay runs. The returns list approved pay only." : undefined),
    payoutSummary(b, monthLabel, month, lines),
    ...runs.flatMap((r) => [payrollRegister(b, r.run, r.lines), paymentList(b, r.run, r.lines)]),
    payeReturn(b, monthLabel, month, due, o.returnRows),
    napsaReturn(b, monthLabel, month, due, o.returnRows),
    nhimaReturn(b, monthLabel, month, due, o.returnRows),
  ];
  // Registers and payment lists for each run carry the run reference so the contents stay clear.
  for (const t of sections)
    if (runs.length > 1 && (t.kind === "payroll-register" || t.kind === "payment-list")) t.title = `${t.title}: ${t.reference}`;

  return {
    title: "Management report",
    business: b.name,
    businessIds: ids(b),
    monthLabel,
    reference: month,
    highlights: [
      { label: "People paid", value: String(people), note: p ? change(people, p.people) : casuals ? `${casuals} casual` : undefined },
      { label: "Gross pay", value: k(gross), note: p ? change(gross, p.gross) : undefined },
      { label: "Net pay to workers", value: k(total(lines, (r) => r.net)) },
      { label: "Total cost to you", value: k(cost), note: p ? change(cost, p.employerCost) : "Gross plus your NAPSA, NHIMA and SDL" },
      { label: "PAYE to ZRA", value: k(s.paye), note: `By ${due}` },
      { label: "Due to ZRA, NAPSA and NHIMA", value: k(s.totalToRemit), note: `By ${due}` },
    ],
    points,
    sections,
  };
}
