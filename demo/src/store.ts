// Test-drive data model. Mirrors src/db/schema.ts, held in the browser.
import {
  addDays,
  calculatePay,
  casualEarnings,
  EMPTY_MTD,
  monthEnd,
  monthOf,
  parseISO,
  proRate,
  toNgwee as K,
  type DeductionLine,
  type EarningLine,
  type MonthToDate,
  type PayResult,
} from "../../src/engine";

export type WorkerType = "permanent" | "contract" | "casual";
export type PayMethod = "airtel" | "mtn" | "zamtel" | "bank" | "cash";

export type Business = {
  name: string;
  tpin: string;
  napsaNo: string;
  nhimaNo: string;
  payDay: number;
  nhimaOn: "gross" | "basic";
  proRataBasis: "calendar" | "working";
  workersCompBp: number;
  pin: string;
  /** Send each worker their payslip on these channels when a pay run is approved. */
  autoPayslipEmail: boolean;
  autoPayslipSms: boolean;
  autoPayslipWhatsapp: boolean;
  reportsEmail: string | null;
  autoReportsEmail: boolean;
};

export type Worker = {
  id: string;
  type: WorkerType;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  nrc: string | null;
  tpin: string | null;
  napsaNo: string | null;
  nhimaNo: string | null;
  department?: string | null;
  jobTitle: string | null;
  startDate: string | null;
  endDate: string | null;
  payFrequency: "monthly" | "weekly" | "daily";
  basicMonthly: number;
  dailyRate: number;
  overtimeHourly: number;
  pieceRates: Record<string, { label: string; rate: number }>;
  payMethod: PayMethod;
  msisdn: string | null;
  bankName: string | null;
  accountNumber: string | null;
  exemptPaye: boolean;
  exemptNapsa: boolean;
  exemptNhima: boolean;
  active: boolean;
};

export type Recurring = {
  id: string;
  workerId: string;
  kind: "earning" | "deduction";
  label: string;
  amount: number;
  taxable: boolean;
  balance: number | null;
  active: boolean;
};
export type RegisterEntry = {
  workerId: string;
  date: string;
  present: boolean;
  days: number;
  units: Record<string, number>;
  overtimeHours: number;
  runId: string | null;
};
export type Run = {
  id: string;
  kind: "monthly" | "casual";
  periodStart: string;
  periodEnd: string;
  payDate: string;
  reference: string;
  status: "draft" | "approved" | "paid";
  createdAt: number;
};
export type Adjustment = {
  id: string;
  runId: string;
  workerId: string;
  kind: "earning" | "deduction";
  label: string;
  amount: number;
  taxable: boolean;
};
export type Payslip = { id: string; runId: string; workerId: string; taxMonth: string; result: PayResult; payMethod: PayMethod };
export type Audit = { at: number; text: string };
/** In the test drive nothing is really sent: messages land here so testers can see what would go out. */
export type OutboxMessage = {
  id: string;
  at: number;
  channel: "email" | "sms" | "whatsapp";
  to: string;
  toName: string | null;
  subject: string | null;
  body: string;
  attachments: string[];
  trigger: "manual" | "auto";
};

export type State = {
  v: 1;
  business: Business;
  workers: Worker[];
  recurring: Recurring[];
  register: RegisterEntry[];
  runs: Run[];
  adjustments: Adjustment[];
  payslips: Payslip[];
  audit: Audit[];
  outbox: OutboxMessage[];
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function todayZM() {
  return new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 10);
}

export function weekStart(d: string) {
  return addDays(d, -((parseISO(d).getUTCDay() + 6) % 7));
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const monthlyReference = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]}-${month.slice(0, 4)}`;
export const casualReference = (end: string) => `CAS-${end.slice(8)}${MONTHS[Number(end.slice(5, 7)) - 1]}${end.slice(2, 4)}`;

export function prevMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
}

function worker(p: Partial<Worker> & Pick<Worker, "type" | "firstName" | "lastName">): Worker {
  return {
    id: uid(),
    phone: null,
    email: null,
    nrc: null,
    tpin: null,
    napsaNo: null,
    nhimaNo: null,
    jobTitle: null,
    startDate: "2025-01-06",
    endDate: null,
    payFrequency: p.type === "casual" ? "weekly" : "monthly",
    basicMonthly: 0,
    dailyRate: 0,
    overtimeHourly: 0,
    pieceRates: {},
    payMethod: "cash",
    msisdn: null,
    bankName: null,
    accountNumber: null,
    exemptPaye: false,
    exemptNapsa: false,
    exemptNhima: false,
    active: true,
    ...p,
  };
}

/** A sample business so the test drive opens with something to look at. */
export function seed(): State {
  const today = todayZM();
  const ruth = worker({
    type: "permanent",
    firstName: "Ruth",
    lastName: "Zulu",
    jobTitle: "Farm manager",
    phone: "260971234567",
    msisdn: "260971234567",
    payMethod: "airtel",
    nrc: "123456/10/1",
    tpin: "1001234567",
    napsaNo: "NP2001001",
    basicMonthly: K("10000"),
    email: "ruth@example.zm",
  });
  const peter = worker({
    type: "permanent",
    firstName: "Peter",
    lastName: "Mwale",
    jobTitle: "Driver",
    phone: "260961234567",
    payMethod: "bank",
    bankName: "Zanaco",
    accountNumber: "0012345678",
    nrc: "234567/11/1",
    basicMonthly: K("6500"),
    overtimeHourly: K("40"),
  });
  const chanda = worker({
    type: "contract",
    firstName: "Chanda",
    lastName: "Mulenga",
    jobTitle: "Packhouse supervisor",
    phone: "260761234567",
    msisdn: "260761234567",
    payMethod: "mtn",
    nrc: "345678/12/1",
    basicMonthly: K("4800"),
    startDate: "2026-03-01",
  });
  const mary = worker({
    type: "casual",
    firstName: "Mary",
    lastName: "Banda",
    phone: "260977000111",
    msisdn: "260977000111",
    payMethod: "airtel",
    nrc: "456789/10/1",
    dailyRate: K("150"),
    pieceRates: { crates: { label: "crates", rate: K("2") } },
    startDate: "2026-06-02",
  });
  const john = worker({
    type: "casual",
    firstName: "John",
    lastName: "Phiri",
    phone: "260966000222",
    msisdn: "260966000222",
    payMethod: "mtn",
    dailyRate: K("150"),
    overtimeHourly: K("25"),
    startDate: "2026-09-01",
  });
  const grace = worker({
    type: "casual",
    firstName: "Grace",
    lastName: "Tembo",
    phone: "260955000333",
    msisdn: "260955000333",
    payMethod: "zamtel",
    dailyRate: K("180"),
    startDate: "2026-10-05",
  });
  const workers = [ruth, peter, chanda, mary, john, grace];

  const register: RegisterEntry[] = [];
  const ws = weekStart(today);
  for (let d = ws; d <= today; d = addDays(d, 1)) {
    const wd = parseISO(d).getUTCDay();
    if (wd === 0) continue;
    register.push({
      workerId: mary.id,
      date: d,
      present: true,
      days: 1,
      units: { crates: 30 + ((wd * 7) % 15) },
      overtimeHours: 0,
      runId: null,
    });
    register.push({
      workerId: john.id,
      date: d,
      present: true,
      days: wd === 6 ? 0.5 : 1,
      units: {},
      overtimeHours: wd === 3 ? 2 : 0,
      runId: null,
    });
    if (wd !== 2) register.push({ workerId: grace.id, date: d, present: true, days: 1, units: {}, overtimeHours: 0, runId: null });
  }

  const s: State = {
    v: 1,
    business: {
      name: "Chilanga Fresh Produce",
      tpin: "1002345678",
      napsaNo: "EMP12345",
      nhimaNo: "NH998877",
      payDay: 25,
      nhimaOn: "gross",
      proRataBasis: "calendar",
      workersCompBp: 0,
      pin: "1234",
      autoPayslipEmail: false,
      autoPayslipSms: true,
      autoPayslipWhatsapp: true,
      reportsEmail: "accounts@chilangafresh.co.zm",
      autoReportsEmail: true,
    },
    workers,
    recurring: [
      { id: uid(), workerId: ruth.id, kind: "earning", label: "Transport", amount: K("500"), taxable: false, balance: null, active: true },
      {
        id: uid(),
        workerId: peter.id,
        kind: "deduction",
        label: "Loan repayment",
        amount: K("400"),
        taxable: true,
        balance: K("2000"),
        active: true,
      },
    ],
    register,
    runs: [],
    adjustments: [],
    payslips: [],
    audit: [{ at: Date.now(), text: "Sample business created" }],
    outbox: [],
  };

  // Last month's payroll, already approved and paid, so history and returns have something in them.
  const last = prevMonth(today.slice(0, 7));
  const run: Run = {
    id: uid(),
    kind: "monthly",
    periodStart: `${last}-01`,
    periodEnd: monthEnd(last),
    payDate: `${last}-25`,
    reference: monthlyReference(last),
    status: "draft",
    createdAt: Date.now() - 86400000 * 30,
  };
  s.runs.push(run);
  calculateRun(s, run.id);
  approveRun(s, run.id);
  run.status = "paid";
  return s;
}

const KEY = "onepayroll-test-drive-v1";

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as State;
      if (s.v === 1) {
        // Saved before reports and sending existed.
        s.outbox ??= [];
        s.business = { ...seed().business, ...s.business };
        return s;
      }
    }
  } catch {
    // Storage blocked or unreadable: start from the sample.
  }
  return seed();
}

export function save(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private windows can refuse storage; the session still works in memory.
  }
}

export class PayrollError extends Error {}

function workersForRun(s: State, run: Run): Worker[] {
  if (run.kind === "monthly")
    return s.workers.filter(
      (w) =>
        w.active &&
        w.type !== "casual" &&
        w.payFrequency === "monthly" &&
        (!w.startDate || w.startDate <= run.periodEnd) &&
        (!w.endDate || w.endDate >= run.periodStart),
    );
  const ids = new Set(
    s.register
      .filter((e) => e.date >= run.periodStart && e.date <= run.periodEnd && (!e.runId || e.runId === run.id))
      .map((e) => e.workerId),
  );
  return s.workers.filter((w) => ids.has(w.id));
}

function monthToDate(s: State, workerId: string, taxMonth: string, excludeRunId: string): MonthToDate {
  const approved = new Set(s.runs.filter((r) => r.status !== "draft").map((r) => r.id));
  return s.payslips
    .filter((p) => p.workerId === workerId && p.taxMonth === taxMonth && p.runId !== excludeRunId && approved.has(p.runId))
    .reduce<MonthToDate>(
      (m, { result: r }) => ({
        gross: m.gross + r.gross,
        taxable: m.taxable + r.taxable,
        paye: m.paye + r.paye,
        napsaBase: m.napsaBase + r.napsaBase,
        napsaEmployee: m.napsaEmployee + r.napsaEmployee,
        napsaEmployer: m.napsaEmployer + r.napsaEmployer,
      }),
      EMPTY_MTD,
    );
}

/** Same rules as src/lib/payroll.ts calculateRun, over browser data. */
export function calculateRun(s: State, runId: string): number {
  const run = s.runs.find((r) => r.id === runId);
  if (!run) throw new PayrollError("Pay run not found");
  if (run.status !== "draft") throw new PayrollError("This pay run is already approved");
  const taxMonth = monthOf(run.payDate);
  const slips: Payslip[] = [];
  for (const w of workersForRun(s, run)) {
    const earnings: EarningLine[] = [];
    const deductions: DeductionLine[] = [];
    if (run.kind === "monthly") {
      const basic = proRate(
        w.basicMonthly,
        { start: run.periodStart, end: run.periodEnd },
        { start: w.startDate, end: w.endDate },
        s.business.proRataBasis,
      );
      if (basic.amount > 0)
        earnings.push({
          code: "basic",
          label: basic.daysPaid < basic.daysInPeriod ? `Basic pay (${basic.daysPaid} of ${basic.daysInPeriod} days)` : "Basic pay",
          amount: basic.amount,
        });
      for (const item of s.recurring.filter((x) => x.workerId === w.id && x.active)) {
        if (item.kind === "earning")
          earnings.push({
            code: `allow:${item.id}`,
            label: item.label,
            amount: item.amount,
            taxable: item.taxable,
            pensionable: item.taxable,
          });
        else {
          const amount = item.balance === null ? item.amount : Math.min(item.amount, item.balance);
          if (amount > 0) deductions.push({ code: `ded:${item.id}`, label: item.label, amount });
        }
      }
    } else {
      const entries = s.register.filter(
        (e) => e.workerId === w.id && e.date >= run.periodStart && e.date <= run.periodEnd && (!e.runId || e.runId === run.id),
      );
      earnings.push(...casualEarnings(entries, { dailyRate: w.dailyRate, pieceRates: w.pieceRates, overtimeHourly: w.overtimeHourly }));
    }
    for (const a of s.adjustments.filter((x) => x.runId === runId && x.workerId === w.id)) {
      if (a.kind === "earning") earnings.push({ code: `adj:${a.id}`, label: a.label, amount: a.amount, taxable: a.taxable });
      else deductions.push({ code: `adj:${a.id}`, label: a.label, amount: a.amount });
    }
    if (!earnings.length) continue;
    const result = calculatePay({
      payDate: run.payDate,
      earnings,
      deductions,
      exempt: { paye: w.exemptPaye, napsa: w.exemptNapsa, nhima: w.exemptNhima },
      nhimaOn: s.business.nhimaOn,
      workersCompRate: s.business.workersCompBp || undefined,
      monthToDate: monthToDate(s, w.id, taxMonth, runId),
    });
    slips.push({ id: uid(), runId, workerId: w.id, taxMonth, result, payMethod: w.payMethod });
  }
  s.payslips = s.payslips.filter((p) => p.runId !== runId).concat(slips);
  return slips.length;
}

export function approveRun(s: State, runId: string) {
  const count = calculateRun(s, runId);
  if (!count) throw new PayrollError("There is nobody to pay in this run");
  const run = s.runs.find((r) => r.id === runId)!;
  const slips = s.payslips.filter((p) => p.runId === runId);
  const negative = slips.filter((p) => p.result.net < 0).length;
  if (negative) throw new PayrollError(`${negative} payslip(s) have net pay below zero`);
  if (run.kind === "casual") {
    const ids = new Set(slips.map((p) => p.workerId));
    for (const e of s.register)
      if (ids.has(e.workerId) && !e.runId && e.date >= run.periodStart && e.date <= run.periodEnd) e.runId = runId;
  }
  for (const p of slips)
    for (const d of p.result.deductions) {
      if (!d.code.startsWith("ded:")) continue;
      const item = s.recurring.find((r) => r.id === d.code.slice(4));
      if (item && item.balance !== null) {
        item.balance = Math.max(0, item.balance - d.amount);
        if (item.balance === 0) item.active = false;
      }
    }
  run.status = "approved";
  s.audit.unshift({ at: Date.now(), text: `Approved ${run.reference} for ${count} worker${count === 1 ? "" : "s"}` });
  return count;
}
