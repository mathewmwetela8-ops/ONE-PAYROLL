import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, payslips, runAdjustments, workers } from "@/db/schema";
import { NETWORK_NAMES, sum, type Network } from "@/engine";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Empty, Field, Input, Money, PageHeader, Select, Stat, buttonClass } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { longDate, monthName, payMethodLabel, statusTone } from "@/lib/format";
import { baseUrl, payslipMessage, shareLinks } from "@/lib/share";
import { addAdjustment, approve, deleteDraft, markPaid, recalculate, removeAdjustment } from "../actions";

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { business } = await requireBusiness();
  const [run] = await db
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.id, id), eq(payRuns.businessId, business.id)));
  if (!run) notFound();

  const rows = await db
    .select({ slip: payslips, worker: workers })
    .from(payslips)
    .innerJoin(workers, eq(workers.id, payslips.workerId))
    .where(and(eq(payslips.runId, id), eq(payslips.businessId, business.id)))
    .orderBy(asc(workers.firstName));
  const adjustments = await db
    .select({ adj: runAdjustments, worker: workers })
    .from(runAdjustments)
    .innerJoin(workers, eq(workers.id, runAdjustments.workerId))
    .where(and(eq(runAdjustments.runId, id), eq(runAdjustments.businessId, business.id)));
  // One-off pay can only go to someone this run already pays.
  const runWorkers = rows.map((r) => r.worker);

  const t = (f: (r: (typeof rows)[number]["slip"]["result"]) => number) => sum(rows.map((r) => f(r.slip.result)));
  const totals = {
    gross: t((r) => r.gross),
    net: t((r) => r.net),
    paye: t((r) => r.paye),
    napsa: t((r) => r.napsaEmployee + r.napsaEmployer),
    nhima: t((r) => r.nhimaEmployee + r.nhimaEmployer),
    sdl: t((r) => r.sdl),
    cost: t((r) => r.employerCost),
  };
  const warnings = rows.flatMap((r) => r.slip.result.warnings.map((w) => `${r.worker.firstName} ${r.worker.lastName}: ${w}`));
  const byMethod = new Map<string, { count: number; total: number }>();
  for (const r of rows) {
    const m = byMethod.get(r.slip.payMethod) ?? { count: 0, total: 0 };
    byMethod.set(r.slip.payMethod, { count: m.count + 1, total: m.total + r.slip.net });
  }
  const base = await baseUrl();
  const period =
    run.kind === "monthly" ? monthName(run.periodStart.slice(0, 7)) : `${longDate(run.periodStart)} to ${longDate(run.periodEnd)}`;
  const slips = rows.map(({ slip, worker }) => ({
    slip,
    worker,
    links: shareLinks({
      msisdn: worker.msisdn ?? worker.phone,
      email: worker.email,
      subject: `Your payslip from ${business.name}`,
      message: payslipMessage({
        firstName: worker.firstName,
        business: business.name,
        period,
        net: slip.net,
        url: `${base}/p/${slip.shareToken}`,
      }),
    }),
  }));

  return (
    <>
      <PageHeader
        title={run.reference}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[run.status]}>{run.status}</Badge>
            {run.kind === "monthly" ? "Monthly payroll" : "Casual workers"} · {period} · pay date {longDate(run.payDate)}
          </span>
        }
        action={
          run.status === "draft" && (
            <div className="flex gap-2">
              <form action={recalculate.bind(null, run.id)}>
                <button className={buttonClass("ghost")}>Recalculate</button>
              </form>
              <form action={deleteDraft.bind(null, run.id)}>
                <button className={buttonClass("danger")}>Delete draft</button>
              </form>
            </div>
          )
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Take-home pay"
          value={<Money n={totals.net} />}
          sub={`${rows.length} worker${rows.length === 1 ? "" : "s"}`}
          tone="sun"
        />
        <Stat label="Gross pay" value={<Money n={totals.gross} />} />
        <Stat label="PAYE" value={<Money n={totals.paye} />} sub="To ZRA by the 10th" />
        <Stat
          label="Total cost to you"
          value={<Money n={totals.cost} />}
          sub={
            <>
              NAPSA <Money n={totals.napsa} /> · NHIMA <Money n={totals.nhima} /> · SDL <Money n={totals.sdl} />
            </>
          }
        />
      </div>

      {warnings.length > 0 && (
        <div className="mb-4 rounded-2xl border border-sun bg-sun/20 p-4 text-sm">
          <strong>Check before approving:</strong>
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card title="Payslips">
          {rows.length === 0 ? (
            <Empty title="Nobody to pay">
              {run.kind === "casual" ? "No unpaid days on the register for these dates." : "Add permanent or contract staff first."}
            </Empty>
          ) : (
            <>
              <ul className="divide-y divide-line sm:hidden">
                {slips.map(({ slip, worker, links }) => {
                  const r = slip.result;
                  return (
                    <li key={slip.id} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <Link href={`/p/${slip.shareToken}`} className="min-w-0 font-bold hover:underline">
                          {worker.firstName} {worker.lastName}
                          <span className="block truncate text-xs font-normal text-muted">{r.earnings.map((e) => e.label).join(", ")}</span>
                        </Link>
                        <Money n={r.net} className="font-extrabold" />
                      </div>
                      <div className="mt-1 text-xs text-muted">
                        Gross <Money n={r.gross} /> · PAYE <Money n={r.paye} /> · NAPSA <Money n={r.napsaEmployee} /> · NHIMA{" "}
                        <Money n={r.nhimaEmployee} />
                        {r.otherDeductions > 0 && (
                          <>
                            {" "}
                            · Other <Money n={r.otherDeductions} />
                          </>
                        )}
                      </div>
                      {run.status !== "draft" && <SendLinks links={links} className="mt-2" />}
                    </li>
                  );
                })}
              </ul>
              <table className="hidden w-full text-sm sm:table">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                    <th className="px-2 py-2">Worker</th>
                    <th className="px-2 py-2 text-right">Gross</th>
                    <th className="px-2 py-2 text-right">PAYE</th>
                    <th className="px-2 py-2 text-right">NAPSA</th>
                    <th className="px-2 py-2 text-right">NHIMA</th>
                    <th className="px-2 py-2 text-right">Other</th>
                    <th className="px-2 py-2 text-right">Net</th>
                    <th className="px-2 py-2">Send</th>
                  </tr>
                </thead>
                <tbody>
                  {slips.map(({ slip, worker, links }) => {
                    const r = slip.result;
                    return (
                      <tr key={slip.id} className="border-b border-line/60 align-top">
                        <td className="px-2 py-2.5">
                          <Link href={`/p/${slip.shareToken}`} className="font-bold hover:underline">
                            {worker.firstName} {worker.lastName}
                          </Link>
                          <div className="text-xs text-muted">{r.earnings.map((e) => e.label).join(", ")}</div>
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Money n={r.gross} />
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Money n={r.paye} />
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Money n={r.napsaEmployee} />
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Money n={r.nhimaEmployee} />
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Money n={r.otherDeductions} />
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold">
                          <Money n={r.net} />
                        </td>
                        <td className="px-2 py-2.5">
                          {run.status === "draft" ? (
                            <span className="text-xs text-muted">After approval</span>
                          ) : (
                            <SendLinks links={links} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </Card>

        <div className="space-y-4">
          {run.status === "draft" ? (
            <>
              <Card title="Approve">
                <p className="mb-3 text-sm text-muted">Check the payslips, then enter your PIN. After approval the numbers are locked.</p>
                <ActionForm action={approve.bind(null, run.id)} className="space-y-3">
                  <Field label="Approval PIN">
                    <Input name="pin" type="password" inputMode="numeric" autoComplete="off" required />
                  </Field>
                  <SubmitButton className="w-full" variant="dark" pendingText="Approving…">
                    Approve payroll
                  </SubmitButton>
                </ActionForm>
              </Card>
              {runWorkers.length > 0 && (
                <Card title="Add overtime, bonus or advance">
                  <ActionForm action={addAdjustment.bind(null, run.id)} className="space-y-3">
                    <Field label="Worker">
                      <Select name="workerId" required>
                        {runWorkers.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.firstName} {w.lastName}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Type">
                        <Select name="kind">
                          <option value="earning">Extra pay</option>
                          <option value="deduction">Deduction</option>
                        </Select>
                      </Field>
                      <Field label="Amount (K)">
                        <Input name="amount" inputMode="decimal" required />
                      </Field>
                    </div>
                    <Field label="What for">
                      <Input name="label" placeholder="Overtime, Bonus, Salary advance…" required />
                    </Field>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="taxable" defaultChecked className="h-5 w-5 accent-brand" /> Extra pay is taxable
                    </label>
                    <SubmitButton variant="ghost" className="w-full">
                      Add and recalculate
                    </SubmitButton>
                  </ActionForm>
                  {adjustments.length > 0 && (
                    <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
                      {adjustments.map(({ adj, worker }) => (
                        <li key={adj.id} className="flex items-center justify-between gap-2 py-2">
                          <span>
                            {worker.firstName}: {adj.label}
                          </span>
                          <span className="flex items-center gap-2">
                            <Money n={adj.kind === "earning" ? adj.amount : -adj.amount} className="font-semibold" />
                            <form action={removeAdjustment.bind(null, run.id, adj.id)}>
                              <button className="text-xs font-bold text-danger">Remove</button>
                            </form>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}
            </>
          ) : (
            <Card title="Pay your workers">
              <p className="mb-3 text-sm text-muted">
                Download a bulk payment file for each wallet or bank, and upload it in your business account. Live payouts switch on once
                the payment partner is connected.
              </p>
              <ul className="space-y-2">
                {[...byMethod.entries()].map(([method, v]) => (
                  <li key={method} className="flex items-center justify-between gap-2 rounded-xl bg-mist p-3 text-sm">
                    <div>
                      <div className="font-bold">{payMethodLabel(method)}</div>
                      <div className="text-xs text-muted">
                        {v.count} worker{v.count === 1 ? "" : "s"} · <Money n={v.total} />
                      </div>
                    </div>
                    {method in NETWORK_NAMES || method === "bank" ? (
                      <a href={`/app/runs/${run.id}/files/${method}`} className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>
                        Download {method === "bank" ? "bank file" : `${NETWORK_NAMES[method as Network].split(" ")[0]} file`}
                      </a>
                    ) : (
                      <span className="text-xs text-muted">Pay in cash</span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={`/app/runs/${run.id}/files/register`} className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>
                  Payroll register (Excel)
                </a>
                <a
                  href={`/app/runs/${run.id}/files/payslips`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass("ghost", "min-h-9 px-3 text-xs")}
                >
                  All payslips (PDF, to print)
                </a>
                <Link href={`/app/reports?run=${run.id}`} className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>
                  Send payslips and reports
                </Link>
              </div>
              {run.status === "approved" ? (
                <form action={markPaid.bind(null, run.id)} className="mt-4">
                  <button className={buttonClass("dark", "w-full")}>Mark everyone as paid</button>
                </form>
              ) : (
                <p className="mt-4 rounded-xl bg-brand/15 p-3 text-center text-sm font-bold text-brand-dark">Everyone has been paid</p>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function SendLinks({ links, className }: { links: ReturnType<typeof shareLinks>; className?: string }) {
  return (
    <div className={`flex gap-1.5 text-xs font-bold ${className ?? ""}`}>
      {links.whatsapp && (
        <a href={links.whatsapp} target="_blank" rel="noreferrer" className="rounded-lg bg-brand/15 px-2.5 py-1.5 text-brand-dark">
          WhatsApp
        </a>
      )}
      {links.sms && (
        <a href={links.sms} className="rounded-lg bg-mist px-2.5 py-1.5">
          SMS
        </a>
      )}
      {links.email && (
        <a href={links.email} className="rounded-lg bg-mist px-2.5 py-1.5">
          Email
        </a>
      )}
    </div>
  );
}
