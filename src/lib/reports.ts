import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, payslips, workers, type Business } from "@/db/schema";
import { formatK, formatMsisdn, normalizeMsisdn, remittanceDue, rulesFor, statutorySummary } from "@/engine";
import { payslipsPdf } from "@/pdf/payslip";
import { managementPdf } from "@/pdf/management";
import { reportPdf } from "@/pdf/report";
import { managementPack, type ManagementPack, type PackRun } from "@/reports/management";
import {
  napsaReturn,
  nhimaReturn,
  payeReturn,
  paymentList,
  payrollRegister,
  payrollSummary,
  reportCsv,
  reportFileName,
  whatIsDue,
  type ReportBusiness,
  type ReportRun,
  type ReportTable,
} from "@/reports/build";
import { CHANNEL_LABEL, sendAndLog, type Attachment, type Channel } from "./delivery";
import { longDate, monthName, payMethodLabel, todayZM } from "./format";
import { payPeriod, payslipDoc } from "./payslip-doc";
import { returnRows } from "./returns";
import { payslipMessage } from "./share";

export const MONTH_REPORTS = ["payroll-summary", "whats-due", "paye-return", "napsa-return", "nhima-return"] as const;
export const RUN_REPORTS = ["payroll-register", "payment-list", "payslips"] as const;
export type ReportKind = (typeof MONTH_REPORTS)[number] | (typeof RUN_REPORTS)[number] | "management";
export type ReportSpec = { kind: ReportKind; month?: string; runId?: string };

export const REPORT_INFO: Record<ReportKind, { title: string; about: string }> = {
  management: { title: "Management report", about: "Every report for the month in one pack, with the headline figures first" },
  "payroll-summary": { title: "Payroll summary", about: "Every pay run in the month with totals" },
  "whats-due": { title: "What is due", about: "PAYE, NAPSA, NHIMA and SDL to pay by the 10th" },
  "paye-return": { title: "PAYE return", about: "For ZRA, one line per employee" },
  "napsa-return": { title: "NAPSA return", about: "Pension contributions, employee and employer" },
  "nhima-return": { title: "NHIMA return", about: "Health insurance contributions" },
  "payroll-register": { title: "Payroll register", about: "Everyone's pay and deductions in this run" },
  "payment-list": { title: "Payment list", about: "Who gets paid where, for the bank or wallets" },
  payslips: { title: "Payslips", about: "Every worker's payslip, one page each" },
};

export function parseSpec(p: URLSearchParams | Record<string, string | undefined>): ReportSpec | null {
  const get = (k: string) => (p instanceof URLSearchParams ? p.get(k) : p[k]) ?? undefined;
  const kind = get("kind") as ReportKind | undefined;
  if (kind && (kind === "management" || (MONTH_REPORTS as readonly string[]).includes(kind))) {
    const month = get("month");
    return month && /^\d{4}-\d{2}$/.test(month) ? { kind, month } : null;
  }
  if (kind && (RUN_REPORTS as readonly string[]).includes(kind)) {
    const runId = get("run");
    return runId && /^[0-9a-f-]{36}$/.test(runId) ? { kind, runId } : null;
  }
  return null;
}

export const specQuery = (s: ReportSpec) =>
  new URLSearchParams(s.runId ? { kind: s.kind, run: s.runId } : { kind: s.kind, month: s.month! });

const reportBusiness = (b: Business): ReportBusiness => ({
  name: b.name,
  tpin: b.tpin,
  napsaNo: b.napsaEmployerNo,
  nhimaNo: b.nhimaEmployerNo,
});

const kindLabel = (k: string) => (k === "monthly" ? "Monthly payroll" : "Casual workers");
const reportRun = (run: typeof payRuns.$inferSelect): ReportRun => ({
  reference: run.reference,
  kindLabel: kindLabel(run.kind),
  period: payPeriod(run),
  payDate: longDate(run.payDate),
  status: run.status,
});

async function runRows(businessId: string, runId: string) {
  const [run] = await db
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.id, runId), eq(payRuns.businessId, businessId)));
  if (!run) return null;
  const rows = await db
    .select({ slip: payslips, worker: workers })
    .from(payslips)
    .innerJoin(workers, eq(workers.id, payslips.workerId))
    .where(and(eq(payslips.runId, runId), eq(payslips.businessId, businessId)))
    .orderBy(asc(workers.firstName), asc(workers.lastName));
  return { run, rows };
}

const account = (w: typeof workers.$inferSelect, method: string) =>
  method === "bank" ? [w.bankName, w.accountNumber].filter(Boolean).join(" ") : w.msisdn ? formatMsisdn(w.msisdn) : null;

/** A table report, or null when the spec points at nothing in this business. */
export async function buildTable(business: Business, spec: ReportSpec): Promise<ReportTable | null> {
  const b = reportBusiness(business);
  if (spec.runId) {
    const data = await runRows(business.id, spec.runId);
    if (!data) return null;
    const lines = data.rows.map(({ slip, worker }) => ({
      name: `${worker.firstName} ${worker.lastName}`,
      nrc: worker.nrc,
      department: worker.department,
      paidTo: payMethodLabel(slip.payMethod),
      account: account(worker, slip.payMethod),
      result: slip.result,
    }));
    if (spec.kind === "payroll-register") return payrollRegister(b, reportRun(data.run), lines);
    if (spec.kind === "payment-list") return paymentList(b, reportRun(data.run), lines);
    return null;
  }
  const month = spec.month!;
  const label = monthName(month);
  const due = longDate(remittanceDue(month, rulesFor(`${month}-01`).remitByDay));
  if (spec.kind === "payroll-summary") {
    const slips = await db
      .select({ run: payRuns, result: payslips.result })
      .from(payslips)
      .innerJoin(payRuns, eq(payRuns.id, payslips.runId))
      .where(and(eq(payslips.businessId, business.id), eq(payslips.taxMonth, month)))
      .orderBy(asc(payRuns.payDate), asc(payRuns.createdAt));
    const runs = [...new Map(slips.map((s) => [s.run.id, s.run])).values()];
    return payrollSummary(
      b,
      label,
      month,
      runs.map((r) => ({ ...reportRun(r), results: slips.filter((s) => s.run.id === r.id).map((s) => s.result) })),
    );
  }
  const rows = (await returnRows(business.id, month)).map((r) => ({ ...r, nrc: r.nrc?.startsWith("id:") ? null : r.nrc }));
  if (spec.kind === "whats-due") return whatIsDue(b, label, due, statutorySummary(month, rows));
  if (spec.kind === "paye-return") return payeReturn(b, label, month, due, rows);
  if (spec.kind === "napsa-return") return napsaReturn(b, label, month, due, rows);
  if (spec.kind === "nhima-return") return nhimaReturn(b, label, month, due, rows);
  return null;
}

const prevMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
};

/** Every report for a month in one pack: headline figures, departments, runs, returns. */
export async function buildManagementPack(business: Business, month: string): Promise<ManagementPack> {
  const b = reportBusiness(business);
  const rows = await db
    .select({ slip: payslips, run: payRuns, worker: workers })
    .from(payslips)
    .innerJoin(payRuns, eq(payRuns.id, payslips.runId))
    .innerJoin(workers, eq(workers.id, payslips.workerId))
    .where(and(eq(payslips.businessId, business.id), eq(payslips.taxMonth, month)))
    .orderBy(asc(payRuns.payDate), asc(payRuns.createdAt), asc(workers.firstName), asc(workers.lastName));
  const runs = new Map<string, PackRun>();
  for (const { slip, run, worker } of rows) {
    if (!runs.has(run.id)) runs.set(run.id, { run: reportRun(run), lines: [] });
    runs.get(run.id)!.lines.push({
      name: `${worker.firstName} ${worker.lastName}`,
      nrc: worker.nrc,
      department: worker.department,
      type: worker.type,
      paidTo: payMethodLabel(slip.payMethod),
      account: account(worker, slip.payMethod),
      result: slip.result,
    });
  }
  const before = prevMonth(month);
  const prev = await db
    .select({ result: payslips.result, workerId: payslips.workerId })
    .from(payslips)
    .where(and(eq(payslips.businessId, business.id), eq(payslips.taxMonth, before)));
  const statRows = (await returnRows(business.id, month)).map((r) => ({ ...r, nrc: r.nrc?.startsWith("id:") ? null : r.nrc }));
  return managementPack({
    business: b,
    month,
    monthLabel: monthName(month),
    due: longDate(remittanceDue(month, rulesFor(`${month}-01`).remitByDay)),
    runs: [...runs.values()],
    returnRows: statRows,
    previous: prev.length
      ? {
          monthLabel: monthName(before),
          gross: prev.reduce((a, p) => a + p.result.gross, 0),
          employerCost: prev.reduce((a, p) => a + p.result.employerCost, 0),
          people: new Set(prev.map((p) => p.workerId)).size,
        }
      : undefined,
  });
}

export type ReportFile = { filename: string; bytes: Uint8Array; contentType: string; title: string };

/** The report as a PDF (or CSV for Excel). Payslips are PDF only, and only once the run is approved. */
export async function buildFile(business: Business, spec: ReportSpec, format: "pdf" | "csv" = "pdf"): Promise<ReportFile | null> {
  if (spec.kind === "management") {
    if (format !== "pdf") return null;
    const pack = await buildManagementPack(business, spec.month!);
    return {
      filename: `management-report-${spec.month}.pdf`,
      bytes: await managementPdf(pack, longDate(todayZM())),
      contentType: "application/pdf",
      title: `Management report, ${pack.monthLabel}`,
    };
  }
  if (spec.kind === "payslips") {
    const data = await runRows(business.id, spec.runId!);
    if (!data || data.run.status === "draft" || format !== "pdf") return null;
    const bytes = await payslipsPdf(data.rows.map(({ slip, worker }) => payslipDoc({ slip, worker, run: data.run, business })));
    return { filename: `payslips-${data.run.reference.toLowerCase()}.pdf`, bytes, contentType: "application/pdf", title: "Payslips" };
  }
  const table = await buildTable(business, spec);
  if (!table) return null;
  if (format === "csv")
    return {
      filename: reportFileName(table, "csv"),
      bytes: new TextEncoder().encode(reportCsv(table)),
      contentType: "text/csv",
      title: table.title,
    };
  return { filename: reportFileName(table, "pdf"), bytes: await reportPdf(table), contentType: "application/pdf", title: table.title };
}

export async function recentRuns(businessId: string, limit = 12) {
  return db
    .select()
    .from(payRuns)
    .where(eq(payRuns.businessId, businessId))
    .orderBy(desc(payRuns.payDate), desc(payRuns.createdAt))
    .limit(limit);
}

/** Email one or more reports as attachments. */
export async function emailReports(o: {
  business: Business;
  specs: ReportSpec[];
  to: string;
  trigger: "manual" | "auto";
  userId?: string | null;
  runId?: string | null;
}) {
  const files = (await Promise.all(o.specs.map((s) => buildFile(o.business, s)))).filter((f): f is ReportFile => !!f);
  if (!files.length) throw new Error("There is nothing to send for that period yet");
  const titles = files.map((f) => f.title);
  const attachments: Attachment[] = files.map((f) => ({ filename: f.filename, content: f.bytes, contentType: f.contentType }));
  return sendAndLog(
    {
      channel: "email",
      to: o.to,
      subject: `${o.business.name}: ${titles.join(", ")}`,
      text: `Hello,\n\nAttached from ${o.business.name}: ${titles.join(", ")}.\n\nSent with OnePayroll by One Digital.`,
      attachments,
    },
    { businessId: o.business.id, trigger: o.trigger, runId: o.runId, userId: o.userId },
  );
}

export type SendSummary = { sent: number; notSetUp: number; failed: number; test: number; skipped: string[] };

/** Send every worker in an approved run their payslip on each channel they can be reached on. */
export async function sendRunPayslips(o: {
  business: Business;
  runId: string;
  channels: Channel[];
  baseUrl: string;
  trigger: "manual" | "auto";
  userId?: string | null;
}): Promise<SendSummary> {
  const data = await runRows(o.business.id, o.runId);
  if (!data) throw new Error("Pay run not found");
  if (data.run.status === "draft") throw new Error("Approve the payroll before sending payslips");
  const period = payPeriod(data.run);
  const summary: SendSummary = { sent: 0, notSetUp: 0, failed: 0, test: 0, skipped: [] };
  for (const { slip, worker } of data.rows) {
    const url = `${o.baseUrl}/p/${slip.shareToken}`;
    const name = `${worker.firstName} ${worker.lastName}`;
    const text = payslipMessage({ firstName: worker.firstName, business: o.business.name, period, net: slip.result.net, url });
    const phone = worker.msisdn ?? (worker.phone ? normalizeMsisdn(worker.phone) : null);
    for (const channel of o.channels) {
      const to = channel === "email" ? worker.email : phone;
      if (!to) {
        summary.skipped.push(`${name} (no ${channel === "email" ? "email" : "phone number"} for ${CHANNEL_LABEL[channel]})`);
        continue;
      }
      const attachments: Attachment[] | undefined =
        channel === "email"
          ? [
              {
                filename: `payslip-${data.run.reference.toLowerCase()}.pdf`,
                content: await payslipsPdf([payslipDoc({ slip, worker, run: data.run, business: o.business })]),
                contentType: "application/pdf",
              },
            ]
          : undefined;
      const r = await sendAndLog(
        {
          channel,
          to,
          toName: name,
          subject: `Your payslip from ${o.business.name} for ${period}`,
          text,
          attachments,
          whatsappParams: [worker.firstName, o.business.name, period, formatK(slip.result.net), url],
        },
        { businessId: o.business.id, trigger: o.trigger, runId: o.runId, workerId: worker.id, userId: o.userId },
      );
      if (r.status === "sent") summary.sent++;
      else if (r.status === "test") summary.test++;
      else if (r.status === "not_set_up") summary.notSetUp++;
      else summary.failed++;
    }
  }
  return summary;
}

/** What the business has switched on to happen when a pay run is approved. Never throws. */
export async function afterApproval(business: Business, runId: string, baseUrl: string, userId: string) {
  try {
    const channels = (
      [
        ["email", business.autoPayslipEmail],
        ["sms", business.autoPayslipSms],
        ["whatsapp", business.autoPayslipWhatsapp],
      ] as const
    )
      .filter(([, on]) => on)
      .map(([c]) => c as Channel);
    if (channels.length) await sendRunPayslips({ business, runId, channels, baseUrl, trigger: "auto", userId });
    if (business.autoReportsEmail && business.reportsEmail)
      await emailReports({
        business,
        to: business.reportsEmail,
        specs: RUN_REPORTS.map((kind) => ({ kind, runId })),
        trigger: "auto",
        userId,
        runId,
      });
  } catch (e) {
    console.error("Automatic sending after approval failed", e);
  }
}

export function summaryText(s: SendSummary) {
  const parts = [
    s.sent && `${s.sent} sent`,
    s.test && `${s.test} logged in test mode`,
    s.notSetUp && `${s.notSetUp} waiting because sending is not set up yet`,
    s.failed && `${s.failed} failed`,
  ].filter(Boolean);
  const head = parts.length ? parts.join(", ") : "Nothing to send";
  return s.skipped.length ? `${head}. Skipped: ${s.skipped.join("; ")}.` : `${head}.`;
}
