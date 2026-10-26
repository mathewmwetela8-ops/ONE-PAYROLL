"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/db";
import { auditLog, memberships, payRuns, payslips, runAdjustments, workers } from "@/db/schema";
import { monthEnd, monthStart, toNgwee } from "@/engine";
import { clearHits, hit } from "@/lib/security/rate-limit";
import { requireWriter, verifySecret } from "@/lib/auth";
import { safe, str } from "@/lib/action";
import { approveRun, calculateRun, PayrollError } from "@/lib/payroll";
import { afterApproval } from "@/lib/reports";
import { baseUrl } from "@/lib/share";
import type { ActionState } from "@/components/forms";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export async function createRun(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const kind = str(fd, "kind") === "casual" ? "casual" : "monthly";
    let periodStart: string, periodEnd: string, payDate: string, reference: string;
    if (kind === "monthly") {
      const month = str(fd, "month");
      if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Choose the month" };
      periodStart = monthStart(month);
      periodEnd = monthEnd(month);
      payDate = str(fd, "payDate");
      reference = `${MONTHS[Number(month.slice(5)) - 1]}-${month.slice(0, 4)}`;
      const [dup] = await db
        .select({ id: payRuns.id })
        .from(payRuns)
        .where(and(eq(payRuns.businessId, business.id), eq(payRuns.kind, "monthly"), eq(payRuns.periodStart, periodStart)));
      if (dup) return { error: `There is already a monthly payroll for ${reference}. Open it from the list.` };
    } else {
      periodStart = str(fd, "start");
      periodEnd = str(fd, "end");
      payDate = str(fd, "payDate") || periodEnd;
      if (!ISO.test(periodStart) || !ISO.test(periodEnd) || periodStart > periodEnd) return { error: "Choose the days to pay for" };
      const [y, m, d] = periodEnd.split("-");
      reference = `CAS-${d}${MONTHS[Number(m) - 1]}${y.slice(2)}`;
    }
    if (!ISO.test(payDate)) return { error: "Choose the pay date" };

    const [run] = await db
      .insert(payRuns)
      .values({ businessId: business.id, kind, periodStart, periodEnd, payDate, reference })
      .returning();
    await calculateRun(db, business.id, run.id);
    await db.insert(auditLog).values({
      businessId: business.id,
      userId: user.id,
      action: "create",
      entity: "pay_run",
      entityId: run.id,
      detail: { kind, reference },
    });
    redirect(`/app/runs/${run.id}`);
  });
}

export async function recalculate(runId: string) {
  const { business } = await requireWriter();
  await calculateRun(db, business.id, runId);
  revalidatePath(`/app/runs/${runId}`);
}

export async function addAdjustment(runId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const [run] = await db
      .select()
      .from(payRuns)
      .where(and(eq(payRuns.id, runId), eq(payRuns.businessId, business.id)));
    if (!run || run.status !== "draft") return { error: "This pay run can no longer be changed" };
    const workerId = str(fd, "workerId");
    const [w] = await db
      .select({ id: workers.id })
      .from(workers)
      .where(and(eq(workers.id, workerId), eq(workers.businessId, business.id)));
    if (!w) return { error: "Choose a worker" };
    const [inRun] = await db
      .select({ id: payslips.id })
      .from(payslips)
      .where(and(eq(payslips.runId, runId), eq(payslips.workerId, workerId)));
    if (!inRun) return { error: "That worker is not in this pay run" };
    const label = str(fd, "label");
    if (!label) return { error: "Say what it is for, like Overtime or Salary advance" };
    let amount: number;
    try {
      amount = toNgwee(str(fd, "amount"));
      if (amount <= 0) throw new Error();
    } catch {
      return { error: "Enter an amount in kwacha" };
    }
    const kind = str(fd, "kind") === "deduction" ? "deduction" : "earning";
    await db
      .insert(runAdjustments)
      .values({ businessId: business.id, runId, workerId, kind, label, amount, taxable: fd.get("taxable") === "on" });
    await db.insert(auditLog).values({
      businessId: business.id,
      userId: user.id,
      action: "adjust",
      entity: "pay_run",
      entityId: runId,
      detail: { workerId, kind, label, amount },
    });
    await calculateRun(db, business.id, runId);
    revalidatePath(`/app/runs/${runId}`);
    return { ok: `${label} added and payroll recalculated` };
  });
}

export async function removeAdjustment(runId: string, adjustmentId: string) {
  const { business } = await requireWriter();
  const [run] = await db
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.id, runId), eq(payRuns.businessId, business.id)));
  if (!run || run.status !== "draft") return;
  await db
    .delete(runAdjustments)
    .where(and(eq(runAdjustments.id, adjustmentId), eq(runAdjustments.runId, runId), eq(runAdjustments.businessId, business.id)));
  await calculateRun(db, business.id, runId);
  revalidatePath(`/app/runs/${runId}`);
}

export async function approve(runId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const [m] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.userId, user.id), eq(memberships.businessId, business.id)));
    if (!m?.approvalPinHash) return { error: "Set your approval PIN in Settings first" };
    if (!(await hit(`pin:${user.id}`, 5, 900)).ok) return { error: "Too many wrong PINs. Wait 15 minutes and try again." };
    if (!(await verifySecret(str(fd, "pin"), m.approvalPinHash))) return { error: "That PIN is not right" };
    await clearHits(`pin:${user.id}`);
    try {
      await approveRun(db, business.id, runId, user.id);
    } catch (e) {
      if (e instanceof PayrollError) return { error: e.message };
      throw e;
    }
    revalidatePath(`/app/runs/${runId}`);
    // Payslips and reports go out after the response, so approval never waits on a slow provider.
    const url = await baseUrl();
    after(() => afterApproval(business, runId, url, user.id));
    const auto = business.autoPayslipEmail || business.autoPayslipSms || business.autoPayslipWhatsapp;
    return {
      ok: auto ? "Approved. Payslips are on their way to your workers." : "Approved. Pay your workers and send their payslips below.",
    };
  });
}

export async function markPaid(runId: string) {
  const { business, user } = await requireWriter();
  const [run] = await db
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.id, runId), eq(payRuns.businessId, business.id)));
  if (!run || run.status !== "approved") return;
  await db.update(payRuns).set({ status: "paid" }).where(eq(payRuns.id, runId));
  await db.update(payslips).set({ payoutStatus: "paid" }).where(eq(payslips.runId, runId));
  await db.insert(auditLog).values({ businessId: business.id, userId: user.id, action: "mark_paid", entity: "pay_run", entityId: runId });
  revalidatePath(`/app/runs/${runId}`);
}

export async function deleteDraft(runId: string) {
  const { business, user } = await requireWriter();
  const [run] = await db
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.id, runId), eq(payRuns.businessId, business.id)));
  if (!run || run.status !== "draft") return;
  await db.delete(payRuns).where(eq(payRuns.id, runId));
  await db.insert(auditLog).values({
    businessId: business.id,
    userId: user.id,
    action: "delete",
    entity: "pay_run",
    entityId: runId,
    detail: { reference: run.reference },
  });
  redirect("/app/runs");
}
