import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { businesses, payRuns, payslips, workers } from "@/db/schema";
import { formatK } from "@/engine";
import { longDate, monthName, payMethodLabel } from "@/lib/format";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Payslip", robots: { index: false, follow: false } };

async function load(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const [row] = await db
    .select({ slip: payslips, worker: workers, run: payRuns, business: businesses })
    .from(payslips)
    .innerJoin(workers, eq(workers.id, payslips.workerId))
    .innerJoin(payRuns, eq(payRuns.id, payslips.runId))
    .innerJoin(businesses, eq(businesses.id, payslips.businessId))
    .where(eq(payslips.shareToken, token));
  // Draft payslips change until approval, so they are not shown to workers.
  return row && row.run.status !== "draft" ? row : null;
}

function Row({ label, value, strong, muted }: { label: string; value: number; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-1.5 ${strong ? "font-extrabold" : ""} ${muted ? "text-muted" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{formatK(value)}</span>
    </div>
  );
}

export default async function PayslipPage({ params }: { params: Promise<{ token: string }> }) {
  const row = await load((await params).token);
  if (!row) notFound();
  const { slip, worker, run, business } = row;
  const r = slip.result;
  const period =
    run.kind === "monthly" ? monthName(run.periodStart.slice(0, 7)) : `${longDate(run.periodStart)} to ${longDate(run.periodEnd)}`;

  return (
    <main className="min-h-screen bg-mist px-4 py-6 print:bg-white print:p-0">
      <article className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-line bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
        <header className="bg-forest px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-brand">Payslip</div>
              <h1 className="mt-1 text-xl font-extrabold">{business.name}</h1>
              {business.tpin && <div className="text-xs text-white/70">TPIN {business.tpin}</div>}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/onepayroll-mark.svg" alt="" className="h-10 w-10 rounded-xl bg-white p-1" />
          </div>
        </header>
        <div className="h-1 bg-sun" />
        <div className="space-y-5 p-6 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-semibold uppercase text-muted">Employee</div>
              <div className="font-bold">
                {worker.firstName} {worker.lastName}
              </div>
              {worker.jobTitle && <div className="text-muted">{worker.jobTitle}</div>}
              {worker.nrc && <div className="text-muted">NRC {worker.nrc}</div>}
              {worker.napsaNo && <div className="text-muted">NAPSA {worker.napsaNo}</div>}
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold uppercase text-muted">Period</div>
              <div className="font-bold">{period}</div>
              <div className="text-muted">Paid {longDate(run.payDate)}</div>
              <div className="text-muted">{payMethodLabel(slip.payMethod)}</div>
            </div>
          </div>

          <section>
            <h2 className="mb-1 border-b border-line pb-1 font-bold">Earnings</h2>
            {r.earnings.map((e) => (
              <Row key={e.code} label={e.label + (e.taxable === false ? " (not taxed)" : "")} value={e.amount} />
            ))}
            <Row label="Gross pay" value={r.gross} strong />
          </section>

          <section>
            <h2 className="mb-1 border-b border-line pb-1 font-bold">Deductions</h2>
            <Row label="PAYE" value={r.paye} />
            <Row label="NAPSA (5%)" value={r.napsaEmployee} />
            <Row label="NHIMA (1%)" value={r.nhimaEmployee} />
            {r.deductions.map((d) => (
              <Row key={d.code} label={d.label} value={d.amount} />
            ))}
            <Row label="Total deductions" value={r.totalDeductions} strong />
          </section>

          <div className="flex items-center justify-between rounded-2xl bg-sun/30 px-4 py-3">
            <span className="font-bold">Net pay</span>
            <span className="text-2xl font-extrabold tabular-nums">{formatK(r.net)}</span>
          </div>

          <section className="text-xs">
            <h2 className="mb-1 font-bold text-muted">Paid by your employer on top of your pay</h2>
            <Row label="NAPSA employer share" value={r.napsaEmployer} muted />
            <Row label="NHIMA employer share" value={r.nhimaEmployer} muted />
          </section>

          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-xs text-muted">Ref {run.reference} · Made with OnePayroll by One Digital</span>
            <PrintButton />
          </div>
        </div>
      </article>
    </main>
  );
}
