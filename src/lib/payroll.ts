import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, ne, or, sql, gte, lte } from "drizzle-orm";
import type { Db } from "@/db";
import { auditLog, businesses, payRuns, payslips, recurringItems, registerEntries, runAdjustments, workers } from "@/db/schema";
import type { Worker } from "@/db/schema";
import {
  calculatePay,
  casualEarnings,
  EMPTY_MTD,
  monthOf,
  proRate,
  type DeductionLine,
  type EarningLine,
  type MonthToDate,
  type PayResult,
} from "@/engine";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Conn = Db | Tx;

export class PayrollError extends Error {}

export function workerName(w: Pick<Worker, "firstName" | "lastName">) {
  return `${w.firstName} ${w.lastName}`.trim();
}

/** Which workers a run pays. */
async function workersForRun(conn: Conn, run: typeof payRuns.$inferSelect) {
  if (run.kind === "monthly") {
    return conn
      .select()
      .from(workers)
      .where(
        and(
          eq(workers.businessId, run.businessId),
          eq(workers.active, true),
          ne(workers.type, "casual"),
          eq(workers.payFrequency, "monthly"),
          or(isNull(workers.startDate), lte(workers.startDate, run.periodEnd)),
          or(isNull(workers.endDate), gte(workers.endDate, run.periodStart)),
        ),
      );
  }
  const ids = await conn
    .selectDistinct({ id: registerEntries.workerId })
    .from(registerEntries)
    .where(
      and(
        eq(registerEntries.businessId, run.businessId),
        gte(registerEntries.date, run.periodStart),
        lte(registerEntries.date, run.periodEnd),
        or(isNull(registerEntries.payRunId), eq(registerEntries.payRunId, run.id)),
      ),
    );
  if (!ids.length) return [];
  return conn
    .select()
    .from(workers)
    .where(
      and(
        eq(workers.businessId, run.businessId),
        inArray(
          workers.id,
          ids.map((x) => x.id),
        ),
      ),
    );
}

/** Pay already made to a worker in the tax month by other approved runs. */
async function monthToDate(conn: Conn, businessId: string, workerId: string, taxMonth: string, excludeRunId: string) {
  const rows = await conn
    .select({ result: payslips.result })
    .from(payslips)
    .innerJoin(payRuns, eq(payRuns.id, payslips.runId))
    .where(
      and(
        eq(payslips.businessId, businessId),
        eq(payslips.workerId, workerId),
        eq(payslips.taxMonth, taxMonth),
        ne(payslips.runId, excludeRunId),
        inArray(payRuns.status, ["approved", "paid"]),
      ),
    );
  return rows.reduce<MonthToDate>(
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

/** Recalculate every payslip in a draft run from current worker data. */
export async function calculateRun(conn: Conn, businessId: string, runId: string) {
  const [run] = await conn
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.id, runId), eq(payRuns.businessId, businessId)));
  if (!run) throw new PayrollError("Pay run not found");
  if (run.status !== "draft") throw new PayrollError("This pay run is already approved");
  const [biz] = await conn.select().from(businesses).where(eq(businesses.id, businessId));
  const taxMonth = monthOf(run.payDate);

  const list = await workersForRun(conn, run);
  const ids = list.map((w) => w.id);
  const recurring = ids.length
    ? await conn
        .select()
        .from(recurringItems)
        .where(and(eq(recurringItems.businessId, businessId), eq(recurringItems.active, true), inArray(recurringItems.workerId, ids)))
    : [];
  const adjustments = await conn
    .select()
    .from(runAdjustments)
    .where(and(eq(runAdjustments.businessId, businessId), eq(runAdjustments.runId, runId)));
  const entries =
    run.kind === "casual" && ids.length
      ? await conn
          .select()
          .from(registerEntries)
          .where(
            and(
              eq(registerEntries.businessId, businessId),
              inArray(registerEntries.workerId, ids),
              gte(registerEntries.date, run.periodStart),
              lte(registerEntries.date, run.periodEnd),
              or(isNull(registerEntries.payRunId), eq(registerEntries.payRunId, run.id)),
            ),
          )
      : [];

  const slips: (typeof payslips.$inferInsert)[] = [];
  for (const w of list) {
    const earnings: EarningLine[] = [];
    const deductions: DeductionLine[] = [];

    if (run.kind === "monthly") {
      const basic = proRate(
        w.basicMonthly,
        { start: run.periodStart, end: run.periodEnd },
        { start: w.startDate, end: w.endDate },
        biz.proRataBasis,
      );
      if (basic.amount > 0)
        earnings.push({
          code: "basic",
          label: basic.daysPaid < basic.daysInPeriod ? `Basic pay (${basic.daysPaid} of ${basic.daysInPeriod} days)` : "Basic pay",
          amount: basic.amount,
        });
    } else {
      earnings.push(
        ...casualEarnings(
          entries.filter((e) => e.workerId === w.id),
          { dailyRate: w.dailyRate, pieceRates: w.pieceRates, overtimeHourly: w.overtimeHourly },
        ),
      );
    }

    // Recurring allowances and deductions apply to monthly runs only.
    if (run.kind === "monthly") {
      for (const item of recurring.filter((x) => x.workerId === w.id)) {
        if (item.kind === "earning")
          earnings.push({
            code: `allow:${item.id}`,
            label: item.label,
            amount: item.amount,
            taxable: item.taxable,
            pensionable: item.pensionable,
          });
        else {
          const amount = item.balance === null ? item.amount : Math.min(item.amount, item.balance);
          if (amount > 0) deductions.push({ code: `ded:${item.id}`, label: item.label, amount });
        }
      }
    }
    for (const a of adjustments.filter((x) => x.workerId === w.id)) {
      if (a.kind === "earning") earnings.push({ code: `adj:${a.id}`, label: a.label, amount: a.amount, taxable: a.taxable });
      else deductions.push({ code: `adj:${a.id}`, label: a.label, amount: a.amount });
    }
    if (!earnings.length) continue;

    const result: PayResult = calculatePay({
      payDate: run.payDate,
      earnings,
      deductions,
      exempt: { paye: w.exemptPaye, napsa: w.exemptNapsa, nhima: w.exemptNhima },
      nhimaOn: biz.nhimaOn,
      workersCompRate: biz.workersCompBp || undefined,
      monthToDate: await monthToDate(conn, businessId, w.id, taxMonth, run.id),
    });
    slips.push({
      businessId,
      runId,
      workerId: w.id,
      taxMonth,
      result,
      gross: result.gross,
      net: result.net,
      payMethod: w.payMethod,
      shareToken: randomBytes(18).toString("base64url"),
    });
  }

  await conn.delete(payslips).where(and(eq(payslips.businessId, businessId), eq(payslips.runId, runId)));
  if (slips.length) await conn.insert(payslips).values(slips);
  return slips.length;
}

/** Recalculate, then lock the run: register days and loan balances are used up. */
export async function approveRun(db: Db, businessId: string, runId: string, userId: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${businessId}))`);
    const count = await calculateRun(tx, businessId, runId);
    if (!count) throw new PayrollError("There is nobody to pay in this run");
    const [run] = await tx.select().from(payRuns).where(eq(payRuns.id, runId));
    const slips = await tx.select().from(payslips).where(eq(payslips.runId, runId));
    const negative = slips.filter((s) => s.net < 0);
    if (negative.length) throw new PayrollError(`${negative.length} payslip(s) have net pay below zero`);

    if (run.kind === "casual") {
      await tx
        .update(registerEntries)
        .set({ payRunId: runId })
        .where(
          and(
            eq(registerEntries.businessId, businessId),
            inArray(
              registerEntries.workerId,
              slips.map((s) => s.workerId),
            ),
            gte(registerEntries.date, run.periodStart),
            lte(registerEntries.date, run.periodEnd),
            isNull(registerEntries.payRunId),
          ),
        );
    }
    for (const s of slips) {
      for (const d of s.result.deductions) {
        if (!d.code.startsWith("ded:")) continue;
        const itemId = d.code.slice(4);
        await tx
          .update(recurringItems)
          .set({
            balance: sql`case when ${recurringItems.balance} is null then null else greatest(${recurringItems.balance} - ${d.amount}, 0) end`,
            active: sql`case when ${recurringItems.balance} is not null and ${recurringItems.balance} - ${d.amount} <= 0 then false else ${recurringItems.active} end`,
          })
          .where(and(eq(recurringItems.id, itemId), eq(recurringItems.businessId, businessId)));
      }
    }
    await tx.update(payRuns).set({ status: "approved", approvedBy: userId, approvedAt: new Date() }).where(eq(payRuns.id, runId));
    await tx.insert(auditLog).values({
      businessId,
      userId,
      action: "approve",
      entity: "pay_run",
      entityId: runId,
      detail: { payslips: count, net: slips.reduce((a, s) => a + s.net, 0) },
    });
    return count;
  });
}
