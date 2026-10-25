import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, min } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, payslips, recurringItems, registerEntries, workers } from "@/db/schema";
import { casualTenureAlert, rulesFor } from "@/engine";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, Input, Money, PageHeader, Select, buttonClass } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { departmentsOf } from "@/lib/departments";
import { longDate, todayZM } from "@/lib/format";
import { addRecurring, saveWorker, setWorkerActive, stopRecurring } from "../actions";
import { WorkerForm } from "../worker-form";

export default async function WorkerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { business } = await requireBusiness();
  const [w] = await db
    .select()
    .from(workers)
    .where(and(eq(workers.id, id), eq(workers.businessId, business.id)));
  if (!w) notFound();

  const items = await db
    .select()
    .from(recurringItems)
    .where(and(eq(recurringItems.workerId, id), eq(recurringItems.businessId, business.id), eq(recurringItems.active, true)));
  const slips = await db
    .select({
      id: payslips.id,
      net: payslips.net,
      gross: payslips.gross,
      token: payslips.shareToken,
      payDate: payRuns.payDate,
      reference: payRuns.reference,
    })
    .from(payslips)
    .innerJoin(payRuns, eq(payRuns.id, payslips.runId))
    .where(and(eq(payslips.workerId, id), eq(payslips.businessId, business.id)))
    .orderBy(desc(payRuns.payDate))
    .limit(12);

  let tenure: ReturnType<typeof casualTenureAlert> | null = null;
  if (w.type === "casual") {
    const [first] = await db
      .select({ d: min(registerEntries.date) })
      .from(registerEntries)
      .where(eq(registerEntries.workerId, id));
    const start = first?.d ?? w.startDate;
    if (start) tenure = casualTenureAlert(start, todayZM(), rulesFor(todayZM()).casualReviewAfterDays);
  }

  return (
    <>
      <PageHeader
        title={`${w.firstName} ${w.lastName}`}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={w.type === "casual" ? "sun" : "good"}>{w.type}</Badge>
            {!w.active && <Badge tone="bad">Left {w.endDate ? longDate(w.endDate) : ""}</Badge>}
            {[w.jobTitle, w.department].filter(Boolean).join(" · ")}
          </span>
        }
        action={
          <form action={setWorkerActive.bind(null, w.id, !w.active)}>
            <button className={buttonClass(w.active ? "danger" : "ghost")}>{w.active ? "Mark as left" : "Reactivate"}</button>
          </form>
        }
      />

      {tenure && tenure.level !== "ok" && (
        <div className="mb-4 rounded-2xl border border-sun bg-sun/20 p-4 text-sm">
          <strong>
            {w.firstName} has worked as a casual for {tenure.days} days.
          </strong>{" "}
          Casual work is meant to be temporary. Review whether they should move to a contract. (The review point is set at{" "}
          {rulesFor(todayZM()).casualReviewAfterDays} days; confirm with your accountant.)
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card title="Details">
          <WorkerForm action={saveWorker.bind(null, w.id)} worker={w} departments={await departmentsOf(business.id)} />
        </Card>

        <div className="space-y-4">
          {w.type !== "casual" && (
            <Card title="Every month">
              {items.length === 0 ? (
                <p className="text-sm text-muted">No regular allowances or deductions.</p>
              ) : (
                <ul className="mb-4 divide-y divide-line text-sm">
                  {items.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                      <div>
                        <div className="font-semibold">{i.label}</div>
                        <div className="text-xs text-muted">
                          {i.kind === "earning" ? (i.taxable ? "Allowance, taxable" : "Allowance, not taxed") : "Deduction"}
                          {i.balance !== null && (
                            <>
                              {" "}
                              · <Money n={i.balance} /> still owed
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Money n={i.kind === "earning" ? i.amount : -i.amount} className="font-bold" />
                        <form action={stopRecurring.bind(null, w.id, i.id)}>
                          <button className="text-xs font-bold text-danger" aria-label={`Stop ${i.label}`}>
                            Stop
                          </button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <ActionForm action={addRecurring.bind(null, w.id)} className="space-y-3 border-t border-line pt-3">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Type">
                    <Select name="kind">
                      <option value="earning">Allowance</option>
                      <option value="deduction">Deduction / loan</option>
                    </Select>
                  </Field>
                  <Field label="Amount (K)">
                    <Input name="amount" inputMode="decimal" required />
                  </Field>
                </div>
                <Field label="Name">
                  <Input name="label" placeholder="Transport, Housing, Loan…" required />
                </Field>
                <Field label="Loan: total owed (K)" hint="Optional. Repayments stop when it is paid off.">
                  <Input name="balance" inputMode="decimal" />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="taxable" defaultChecked className="h-5 w-5 accent-brand" /> Allowance is taxable
                </label>
                <SubmitButton variant="ghost" className="w-full">
                  Add
                </SubmitButton>
              </ActionForm>
            </Card>
          )}

          <Card title="Payslips">
            {slips.length === 0 ? (
              <p className="text-sm text-muted">No payslips yet.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {slips.map((s) => (
                  <li key={s.id}>
                    <Link href={`/p/${s.token}`} className="flex justify-between py-2 hover:underline">
                      <span>
                        {longDate(s.payDate)} <span className="text-muted">· {s.reference}</span>
                      </span>
                      <Money n={s.net} className="font-bold" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
